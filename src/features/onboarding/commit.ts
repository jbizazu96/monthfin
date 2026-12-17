import { collection, doc, serverTimestamp, writeBatch } from '@react-native-firebase/firestore';

import { db, paths, reportWriteError, type HouseholdCollection } from '@/lib/firebase';
import { scheduleReminders, type BillReminder, type PaydayReminder } from '@/lib/notifications';
import { firstPaydayToAsk, monthOfDateKey, parseDateKey } from '@/lib/money';
import type { DateKey } from '@/types';

import { INCOME_CATEGORIES, type OnboardingDraft } from './draft';
import { nextMonthlyDate } from './plan';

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
  INCOME_CATEGORIES.forEach((category, index) => {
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
    });
  batch.set(doc(db, paths.sub(hid, 'budgets'), month), { plannedCents });

  // Paychecks become recurring income with an estimated amount. `nextDate` is the next payday
  // to ask about: on that day the app asks for the real amount and date (see features/paydays).
  const paydays: PaydayReminder[] = [];
  for (const income of draft.incomes) {
    if (!income.amountCents) continue;
    const isPaycheck = income.fixedName;
    const nextDate = firstPaydayToAsk(income.lastPaid, income.frequency, today);
    const dueDay =
      income.frequency === 'monthly' ? parseDateKey(income.lastPaid).getDate() : undefined;
    batch.set(newDoc('recurring'), {
      name: isPaycheck ? `${income.who}'s paycheck` : income.who.trim() || 'Other income',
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
  const bills: BillReminder[] = [];
  for (const debt of draft.debts) {
    const ref = newDoc('accounts');
    accountIdByKey[debt.key] = ref.id;
    batch.set(ref, {
      name: debt.name.trim(),
      type: debt.type,
      openingBalanceCents: debt.balanceCents,
      openedOn: today,
      ...(debt.interestRate !== undefined ? { interestRate: debt.interestRate } : {}),
      minPaymentCents: debt.minPaymentCents,
    });
    if (debt.minPaymentCents > 0) {
      const dueDay = debt.dueDay;
      // The picked date, unless it already passed (onboarding left open for days).
      const nextDate = debt.nextDue >= today ? debt.nextDue : nextMonthlyDate(today, dueDay);
      batch.set(newDoc('recurring'), {
        name: debt.name.trim(),
        template: {
          type: 'debt_payment',
          amountCents: debt.minPaymentCents,
          accountId: ref.id,
          memberId: uid,
        },
        frequency: 'monthly',
        dueDay,
        nextDate,
        remind: draft.reminders.bills,
      });
      bills.push({ name: debt.name.trim(), dueDay });
    }
  }

  // Goals (any number). A pay-off goal points at its debt's account. A savings goal gets its
  // own savings account (starting at $0), so money put in from Quick add counts toward it.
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
        openingBalanceCents: 0,
        openedOn: today,
      });
    }
    batch.set(newDoc('goals'), {
      name: goal.name.trim(),
      type: goal.kind,
      targetCents: goal.targetCents,
      targetDate: goal.targetMonth,
      ...(accountId ? { accountId } : {}),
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
