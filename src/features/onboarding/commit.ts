import { collection, doc, serverTimestamp, writeBatch } from '@react-native-firebase/firestore';

import {
  addDebtToBatch,
  db,
  paths,
  reportWriteError,
  type HouseholdCollection,
} from '@/lib/firebase';
import { scheduleReminders, type BillReminder, type PaydayReminder } from '@/lib/notifications';
import { possessive, t } from '@/lib/i18n';
import { monthOfDateKey, parseDateKey } from '@/lib/money';
import { markFirstPayday } from '@/features/paydays/logic';
import type { DateKey } from '@/types';

import { incomeCategories, type OnboardingDraft } from './draft';
import { goalMonthly, nextMonthlyDate } from './plan';

interface CommitInput {
  householdId: string;
  uid: string;
  draft: OnboardingDraft;
  today: DateKey;
}

/**
 * Save everything from onboarding in one batch (all or nothing):
 * categories + this month's budget, paychecks and debt payments as recurring items,
 * debts as accounts, the goals, this person's reminder settings, and "onboarded".
 *
 * Not awaited: Firestore applies it locally at once (so the app moves to Home right away)
 * and sends it when online. Reminders are scheduled on the phone afterwards.
 */
export function commitOnboarding({ householdId: hid, uid, draft, today }: CommitInput): void {
  const batch = writeBatch(db);
  // A new document with a generated id in one of the household's collections.
  const newDoc = (name: HouseholdCollection) => doc(collection(db, paths.sub(hid, name)));
  const month = monthOfDateKey(today);

  // Categories: income ones first, then the checked expense ones in list order.
  const incomeCategoryIds: string[] = [];
  incomeCategories().forEach((category, index) => {
    const ref = newDoc('categories');
    incomeCategoryIds.push(ref.id);
    batch.set(ref, {
      name: category.name,
      kind: 'income',
      icon: category.icon,
      order: index,
      quick: false,
      archived: false,
    });
  });
  const plannedCents: Record<string, number> = {};
  const rentBills: BillReminder[] = [];
  draft.categories
    .filter((category) => category.checked)
    .forEach((category, index) => {
      const ref = newDoc('categories');
      batch.set(ref, {
        name: category.name.trim(),
        kind: 'expense',
        icon: category.icon,
        order: index,
        quick: category.quick,
        archived: false,
      });
      if (category.plannedCents) plannedCents[ref.id] = category.plannedCents;
      // Rent with a due date picked: also a monthly bill for the planned amount.
      if (category.bill && category.dueNext && category.plannedCents) {
        const dueDay = parseDateKey(category.dueNext).getDate();
        const nextDate =
          category.dueNext >= today ? category.dueNext : nextMonthlyDate(today, dueDay);
        batch.set(newDoc('recurring'), {
          name: category.name.trim(),
          template: {
            type: 'expense',
            amountCents: category.plannedCents,
            categoryId: ref.id,
            memberId: uid,
          },
          frequency: 'monthly',
          dueDay,
          nextDate,
          remind: draft.reminders.bills,
        });
        rentBills.push({ name: category.name.trim(), nextDate, frequency: 'monthly', dueDay });
      }
    });
  batch.set(doc(db, paths.sub(hid, 'budgets'), month), { plannedCents });

  // Paychecks become recurring income with an estimated amount. `nextDate` is the payday to ask
  // about: the last paycheck itself, so the payday popup asks for its real amount right after
  // onboarding (one from last month can count in this month), then each payday after it.
  const paydays: PaydayReminder[] = [];
  for (const income of draft.incomes) {
    // The income step lets only complete paychecks through; an empty partner card is skipped.
    if (!income.amountCents || !income.frequency || !income.lastPaid) continue;
    const isPaycheck = income.fixedName;
    const nextDate = income.lastPaid;
    const dueDay =
      income.frequency === 'monthly' ? parseDateKey(income.lastPaid).getDate() : undefined;
    const ref = newDoc('recurring');
    markFirstPayday(ref.id);
    batch.set(ref, {
      name: isPaycheck
        ? t('onboarding.income.paycheckName', { who: income.who, whose: possessive(income.who) })
        : income.who.trim() || t('categories.defaults.otherIncome'),
      template: {
        type: 'income',
        amountCents: income.amountCents,
        categoryId: incomeCategoryIds[isPaycheck ? 0 : 1],
        memberId: uid,
      },
      frequency: income.frequency,
      ...(dueDay !== undefined ? { dueDay } : {}),
      nextDate,
      remind: true,
      estimate: true,
    });
    paydays.push({ nextDate, frequency: income.frequency, dueDay });
  }

  // Debts become accounts, and their monthly payment a recurring debt payment.
  const accountIdByKey: Record<string, string> = {};
  const bills: BillReminder[] = [...rentBills];
  for (const debt of draft.debts) {
    // The picked date, unless it already passed (onboarding left open for days).
    const nextDate = debt.nextDue >= today ? debt.nextDue : nextMonthlyDate(today, debt.dueDay);
    accountIdByKey[debt.key] = addDebtToBatch(
      batch,
      hid,
      { ...debt, nextDate },
      { uid, today, remind: draft.reminders.bills },
    );
    if (debt.minPaymentCents > 0) {
      bills.push({ name: debt.name.trim(), nextDate, frequency: 'monthly', dueDay: debt.dueDay });
    }
  }

  // Goals (any number). A pay-off goal points at its debt's account. A savings goal gets its
  // own savings account, starting at what is already saved for it, so money put in from Quick
  // add counts toward it.
  for (const goal of draft.goals) {
    if (!goal.targetCents) continue;
    let accountId = goal.debtKey ? accountIdByKey[goal.debtKey] : undefined;
    if (goal.kind === 'pay_off' && !accountId) continue; // its debt was removed
    if (goal.kind === 'save') {
      const savings = newDoc('accounts');
      accountId = savings.id;
      batch.set(savings, {
        name: goal.name.trim(),
        type: 'savings',
        openingBalanceCents: goal.startCents ?? 0,
        openedOn: today,
      });
    }
    batch.set(newDoc('goals'), {
      name: goal.name.trim(),
      type: goal.kind,
      targetCents: goal.targetCents,
      targetDate: goal.targetMonth,
      ...(accountId ? { accountId } : {}),
      ...(goal.kind === 'save' ? { monthlyCents: goalMonthly(goal, month) } : {}),
      ...(goal.kind === 'save' && goal.startMonth ? { startMonth: goal.startMonth } : {}),
    });
  }

  // Reminder choices are per person, so they live under the user, not the household.
  const { enabled, ...settings } = draft.reminders;
  const reminderSettings = enabled
    ? settings
    : { ...settings, daily: false, bills: false, checkin: false };
  batch.set(doc(db, paths.userPrivate(uid, 'reminders')), reminderSettings);

  batch.update(doc(db, paths.user(uid)), { onboardedAt: serverTimestamp() });

  batch.commit().catch(reportWriteError('commitOnboarding'));
  if (enabled)
    scheduleReminders(reminderSettings, bills, paydays).catch(
      reportWriteError('scheduleReminders'),
    );
}
