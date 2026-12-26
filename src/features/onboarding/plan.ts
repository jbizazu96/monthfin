import { getDaysInMonth } from 'date-fns';

import {
  addMonthsToKey,
  averageMonthly,
  goalPace,
  monthsBetween,
  parseDateKey,
  simulatePayoff,
  toDateKey,
} from '@/lib/money';
import type { Cents, DateKey, MonthKey, ReminderSettings } from '@/types';

import type { CategoryDraft, DebtDraft, GoalDraft, IncomeDraft, OnboardingDraft } from './draft';

/** "About per month": the average month of every estimated paycheck. */
export function expectedMonthlyIncome(incomes: IncomeDraft[]): Cents {
  return incomes.reduce(
    (sum, income) =>
      income.amountCents && income.frequency
        ? sum + averageMonthly(income.amountCents, income.frequency)
        : sum,
    0,
  );
}

/** How far back "When was the last paycheck?" goes: one pay period (a month until picked). */
export function lastPaidWindowDays(frequency: IncomeDraft['frequency']): number {
  return frequency === 'weekly' ? 7 : frequency === 'biweekly' ? 14 : 31;
}

export type IncomeField = 'name' | 'amount' | 'frequency' | 'lastPaid';

/** A paycheck card with everything filled in, ready to be saved. */
export function incomeComplete(income: IncomeDraft): boolean {
  return incomeMissing(income).length === 0;
}

/** What a paycheck card still needs: amount, how often, last payday (and a name for "other"). */
export function incomeMissing(income: IncomeDraft): IncomeField[] {
  const missing: IncomeField[] = [];
  if (!income.fixedName && !income.who.trim()) missing.push('name');
  if (!income.amountCents) missing.push('amount');
  if (!income.frequency) missing.push('frequency');
  if (!income.lastPaid) missing.push('lastPaid');
  return missing;
}

/** True once anything is filled in on a card (a partner's card left empty is fine). */
export function incomeStarted(income: IncomeDraft): boolean {
  return (
    !!income.amountCents ||
    !!income.frequency ||
    !!income.lastPaid ||
    (!income.fixedName && !!income.who.trim())
  );
}

/**
 * Why Continue can't go on from the income step (Josue's rule: everything on a paycheck is
 * required): 'none' when no paycheck is complete, 'incomplete' when one was started and not
 * finished, else null.
 */
export function incomeProblem(incomes: IncomeDraft[]): 'none' | 'incomplete' | null {
  if (incomes.some((income) => incomeStarted(income) && !incomeComplete(income))) {
    return 'incomplete';
  }
  return incomes.some(incomeComplete) ? null : 'none';
}

/** Spending categories the budget step needs ticked before Continue (Josue's rule). */
export const MIN_SPENDING_CATEGORIES = 3;

/**
 * Why Continue can't go on from the budget step (Josue's rules): fewer than 3 categories ticked,
 * a ticked category without an amount, or Rent ticked without its next due date. Null when it can.
 */
export function budgetProblem(categories: CategoryDraft[]): 'few' | 'amounts' | 'dueDate' | null {
  const ticked = categories.filter((c) => c.checked);
  if (ticked.length < MIN_SPENDING_CATEGORIES) return 'few';
  if (ticked.some((c) => !c.plannedCents)) return 'amounts';
  return ticked.some((c) => c.bill && !c.dueNext) ? 'dueDate' : null;
}

export function plannedSpending(categories: CategoryDraft[]): Cents {
  return categories.reduce((sum, c) => sum + (c.checked && c.plannedCents ? c.plannedCents : 0), 0);
}

export function monthlyDebtPayments(debts: DebtDraft[]): Cents {
  return debts.reduce((sum, debt) => sum + debt.minPaymentCents, 0);
}

/**
 * What the goal asks for each month. A pay-off goal is already covered by the debt payment,
 * so it adds nothing here (no double counting).
 */
export function goalMonthly(
  goal: Pick<GoalDraft, 'kind' | 'targetCents' | 'targetMonth' | 'startCents' | 'startMonth'>,
  currentMonth: MonthKey,
): Cents {
  if (goal.kind === 'pay_off' || !goal.targetCents) return 0;
  // The goal minus what is already saved, spread over this month through its month, in whole
  // dollars: the same number as the goal's page (`goalNeed`).
  // From this month, or the start month when that's later.
  const from = goal.startMonth && goal.startMonth > currentMonth ? goal.startMonth : currentMonth;
  const months = Math.max(1, monthsBetween(from, goal.targetMonth) + 1);
  return Math.ceil(goalPace(goal.targetCents, goal.startCents ?? 0, months) / 100) * 100;
}

/** What all savings goals together ask for each month. */
export function goalsMonthly(goals: GoalDraft[], currentMonth: MonthKey): Cents {
  return goals.reduce((sum, goal) => sum + goalMonthly(goal, currentMonth), 0);
}

export interface DebtFreeEstimate {
  /** Month the last debt is paid, or null if payments don't cover interest. */
  month: MonthKey | null;
  monthlyCents: Cents;
  count: number;
}

/** Debt-free date paying only the minimums, from the current month. null when there are no debts. */
export function debtFreeEstimate(
  debts: DebtDraft[],
  currentMonth: MonthKey,
): DebtFreeEstimate | null {
  if (debts.length === 0) return null;
  const plan = simulatePayoff(
    debts.map((debt) => ({
      id: debt.key,
      balanceCents: debt.balanceCents,
      apr: debt.interestRate,
      minPaymentCents: debt.minPaymentCents,
    })),
  );
  return {
    month: plan ? addMonthsToKey(currentMonth, plan.months) : null,
    monthlyCents: monthlyDebtPayments(debts),
    count: debts.length,
  };
}

export interface MonthPlan {
  incomeCents: Cents;
  spendingCents: Cents;
  debtCents: Cents;
  goalCents: Cents;
  /** Left for everything else. Can be negative. */
  leftCents: Cents;
}

export function monthPlan(draft: OnboardingDraft, currentMonth: MonthKey): MonthPlan {
  const incomeCents = expectedMonthlyIncome(draft.incomes);
  const spendingCents = plannedSpending(draft.categories);
  const debtCents = monthlyDebtPayments(draft.debts);
  const goalCents = goalsMonthly(draft.goals, currentMonth);
  return {
    incomeCents,
    spendingCents,
    debtCents,
    goalCents,
    leftCents: incomeCents - spendingCents - debtCents - goalCents,
  };
}

/** The next date on or after `today` that falls on `dueDay` (clamped to short months). */
export function nextMonthlyDate(today: DateKey, dueDay: number): DateKey {
  const date = parseDateKey(today);
  const clamp = (year: number, month: number) =>
    Math.min(dueDay, getDaysInMonth(new Date(year, month, 1)));
  const thisMonth = new Date(
    date.getFullYear(),
    date.getMonth(),
    clamp(date.getFullYear(), date.getMonth()),
  );
  if (toDateKey(thisMonth) >= today) return toDateKey(thisMonth);
  const year = date.getMonth() === 11 ? date.getFullYear() + 1 : date.getFullYear();
  const month = (date.getMonth() + 1) % 12;
  return toDateKey(new Date(year, month, clamp(year, month)));
}

/**
 * The reminders saved at the end of onboarding (Josue's rule). The four shown on the Reminders
 * step are only the start: "Turn on reminders", once the phone allows it, also turns on the rest
 * (over-budget heads-ups, partner activity and the emails), so nothing is left off without the
 * person knowing. "Not now" (or a phone that says no) turns every phone reminder off; the
 * emails stay on (each has its own Stop link). All of it changes later in Profile → Reminders.
 */
export function onboardingReminders(
  draft: ReminderSettings & { enabled: boolean },
): ReminderSettings {
  const { enabled, ...settings } = draft;
  if (enabled) {
    return {
      ...settings,
      budgetAlerts: true,
      partner: true,
      paydayEmail: true,
      checkinEmail: true,
      winsEmail: true,
    };
  }
  return {
    ...settings,
    daily: false,
    bills: false,
    checkin: false,
    paydays: false,
    budgetAlerts: false,
    partner: false,
  };
}
