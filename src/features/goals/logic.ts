import {
  addMonthsToKey,
  debtBalance,
  formatMoney,
  goalOnTrack,
  goalPace,
  monthInText,
  monthsBetween,
  payoffMonth,
  savingsBalance,
} from '@/lib/money';
import { monthlyPayment } from '@/features/debts/logic';
import { purchaseKind } from '@/features/purchase/logic';
import type { Account, Cents, Entry, Goal, MonthKey, MonthSummary, RecurringItem } from '@/types';
import { t } from '@/lib/i18n';

/** Everything a goal card shows (mockup 21). */
export interface GoalStatus {
  /** Saved so far (save goals) or paid off so far (pay-off goals), 0 to target. */
  doneCents: Cents;
  targetCents: Cents;
  share: number;
  reached: boolean;
  /** "Save · by Dec 2027" or "Debt · Jan 2030". */
  kindLabel: string;
  /** "On track · $417 a month", "Behind · add $80 more a month to catch up", … */
  line: string;
  onTrack: boolean;
  /** Savings goals: what to put in this month, and what they planned each month. */
  paceCents: Cents;
  plannedCents: Cents;
  /** Put in this month so far. */
  thisMonthCents: Cents;
}

type DatedEntry = Pick<Entry, 'type' | 'amountCents' | 'accountId' | 'date'>;

export function goalStatus(
  goal: Goal,
  accounts: Account[],
  entries: DatedEntry[],
  recurring: RecurringItem[],
  currentMonth: MonthKey,
): GoalStatus {
  const account = accounts.find((a) => a.id === goal.accountId);
  return goal.type === 'save'
    ? saveStatus(goal, account, entries, currentMonth)
    : payOffStatus(goal, account, entries, recurring, currentMonth);
}

function saveStatus(
  goal: Goal,
  account: Account | undefined,
  entries: DatedEntry[],
  currentMonth: MonthKey,
): GoalStatus {
  const saved = account ? Math.max(0, savingsBalance(account, entries)) : 0;
  // The pace is set from what was saved before this month, so it holds still all month.
  const before = account
    ? Math.max(
        0,
        savingsBalance(
          account,
          entries.filter((e) => e.date < `${currentMonth}-01`),
        ),
      )
    : 0;
  const pace = goalPace(goal.targetCents, before, monthsBetween(currentMonth, goal.targetDate));
  const planned = goal.monthlyCents ?? pace;
  const reached = saved >= goal.targetCents;
  const onTrack = reached || goalOnTrack(planned, pace);
  const line = reached
    ? t('goals.reached')
    : onTrack
      ? t('goals.onTrack', { amount: formatMoney(planned, { whole: true }) })
      : t('goals.behindAdd', { amount: formatMoney(pace - planned, { whole: true }) });
  return {
    doneCents: Math.min(saved, goal.targetCents),
    targetCents: goal.targetCents,
    share: goal.targetCents > 0 ? Math.min(1, saved / goal.targetCents) : 1,
    reached,
    kindLabel: t('goals.saveBy', {
      kind: goal.purchase ? purchaseKind(goal.purchase.kind).label : t('goals.save'),
      month: monthInText(goal.targetDate, 'MMM yyyy'),
    }),
    line,
    onTrack,
    paceCents: pace,
    plannedCents: planned,
    thisMonthCents: Math.max(0, saved - before),
  };
}

function payOffStatus(
  goal: Goal,
  account: Account | undefined,
  entries: DatedEntry[],
  recurring: RecurringItem[],
  currentMonth: MonthKey,
): GoalStatus {
  const balance = account ? Math.max(0, debtBalance(account, entries)) : goal.targetCents;
  const monthly = account ? monthlyPayment(account, recurring) : 0;
  const done = Math.max(0, Math.min(goal.targetCents, goal.targetCents - balance));
  const reached = account !== undefined && balance <= 0;
  const month = payoffMonth(
    { balanceCents: balance, apr: account?.interestRate, monthlyCents: monthly },
    currentMonth,
  );
  const onTrack = reached || (month !== null && month <= goal.targetDate);
  const line = reached
    ? t('goals.paidOff')
    : month === null
      ? t('goals.addPayment')
      : onTrack
        ? t('goals.onTrack', { amount: formatMoney(monthly, { whole: true }) })
        : t('goals.behindPaidOff', { month: monthInText(month, 'MMM yyyy') });
  return {
    doneCents: done,
    targetCents: goal.targetCents,
    share: goal.targetCents > 0 ? done / goal.targetCents : 1,
    reached,
    kindLabel: t('goals.debtMonth', { month: monthInText(month ?? goal.targetDate, 'MMM yyyy') }),
    line,
    onTrack,
    paceCents: 0,
    plannedCents: monthly,
    thisMonthCents: 0,
  };
}

/**
 * What "Add to a goal" starts with: what is still planned for this month (the pace when
 * behind), or the usual monthly amount once this month's is in.
 */
export function suggestedDeposit(status: GoalStatus): Cents {
  const want = Math.max(status.plannedCents, status.paceCents);
  const left = want - status.thisMonthCents;
  return left > 0 ? left : status.plannedCents;
}

/** The quick amounts: $100, the suggestion, $500 (no repeats), smallest first. */
export function depositChoices(suggested: Cents): Cents[] {
  return [...new Set([10000, suggested, 50000].filter((c) => c > 0))].sort((a, b) => a - b);
}

/** "56% there · on track for Dec 2027" after putting `afterCents` in. */
export function afterDepositLine(
  goal: Pick<Goal, 'targetCents' | 'targetDate'>,
  afterCents: Cents,
  plannedCents: Cents,
  currentMonth: MonthKey,
): string {
  const percent = Math.min(100, Math.floor((afterCents / Math.max(goal.targetCents, 1)) * 100));
  if (afterCents >= goal.targetCents) return t('goals.reachesGoal');
  if (plannedCents <= 0) return t('goals.percentThere', { percent });
  const finish = addMonthsToKey(
    currentMonth,
    Math.ceil((goal.targetCents - afterCents) / plannedCents),
  );
  return t(finish <= goal.targetDate ? 'goals.onTrackFor' : 'goals.atThisPace', {
    percent,
    month: monthInText(finish, 'MMM yyyy'),
  });
}

/** "You did it 2 months early." on the Goal reached screen. */
export function reachedLine(targetDate: MonthKey, currentMonth: MonthKey): string {
  const early = monthsBetween(currentMonth, targetDate);
  if (early > 1) return t('goals.monthsEarly', { count: early });
  if (early === 1) return t('goals.monthEarly');
  if (early === 0) return t('goals.onTime');
  return t('goals.didIt');
}

/**
 * How many weeks of usual spending a saved amount covers, from the last 3 months with entries
 * before this one (or this month if there are none yet). null without spending to compare.
 */
export function weeksOfSpending(
  savedCents: Cents,
  months: Record<MonthKey, MonthSummary>,
  currentMonth: MonthKey,
): number | null {
  const past = Object.keys(months)
    .filter((m) => m < currentMonth && months[m].entryCount > 0)
    .sort()
    .slice(-3);
  const used = past.length > 0 ? past : months[currentMonth] ? [currentMonth] : [];
  const spent = used
    .map((m) => months[m].spentCents + months[m].debtPaidCents)
    .filter((c) => c > 0);
  if (spent.length === 0) return null;
  const monthly = spent.reduce((a, b) => a + b, 0) / spent.length;
  const weeks = Math.round(savedCents / ((monthly * 12) / 52));
  return weeks >= 1 ? weeks : null;
}

/** Total saved across savings goals (mockup 21's footer). */
export function totalSaved(statuses: { goal: Goal; status: GoalStatus }[]): Cents {
  return statuses
    .filter(({ goal }) => goal.type === 'save')
    .reduce((sum, { status }) => sum + status.doneCents, 0);
}

/**
 * Savings goals saved before goals stored a monthly plan (onboarding before Milestone 9): give
 * each one its pace this month as its plan, so "on track" can compare against it from now on.
 */
export function goalsMissingPlan(
  goals: Goal[],
  accounts: Account[],
  entries: DatedEntry[],
  currentMonth: MonthKey,
): { id: string; monthlyCents: Cents }[] {
  return goals
    .filter((goal) => goal.type === 'save' && goal.monthlyCents === undefined)
    .map((goal) => ({
      id: goal.id,
      monthlyCents: goalStatus(goal, accounts, entries, [], currentMonth).paceCents,
    }));
}

/** What goes away with a goal. */
export interface GoalRemoval {
  /** A savings goal's own savings account (unless another goal uses it too). */
  accountId: string | null;
  /** Repeating items that put money into that account. */
  recurringIds: string[];
  /** Money saved in that account, to name in the warning. */
  savedCents: Cents;
}

/**
 * Deleting a goal removes it everywhere (Josue's choice): a savings goal takes its savings
 * account and repeating deposits with it. Past deposits stay in their months, so earlier
 * totals don't change. A pay-off goal only goes itself: the debt is real and stays.
 */
export function goalRemoval(
  goal: Pick<Goal, 'id' | 'type' | 'accountId'>,
  goals: Pick<Goal, 'id' | 'accountId'>[],
  accounts: Account[],
  entries: Pick<Entry, 'type' | 'amountCents' | 'accountId'>[],
  recurring: RecurringItem[],
): GoalRemoval {
  const account = accounts.find((a) => a.id === goal.accountId && a.type === 'savings');
  const shared = goals.some((g) => g.id !== goal.id && g.accountId === goal.accountId);
  if (goal.type !== 'save' || !account || shared) {
    return { accountId: null, recurringIds: [], savedCents: 0 };
  }
  return {
    accountId: account.id,
    recurringIds: recurring.filter((r) => r.template?.accountId === account.id).map((r) => r.id),
    savedCents: Math.max(0, savingsBalance(account, entries)),
  };
}

/**
 * Savings accounts left behind by goals deleted before goals took their account with them
 * (every savings account is made for a goal), and their repeating deposits.
 */
export function orphanSavings(
  goals: Pick<Goal, 'accountId'>[],
  accounts: Account[],
  recurring: RecurringItem[],
): { accountIds: string[]; recurringIds: string[] } {
  const used = new Set(goals.map((g) => g.accountId));
  const accountIds = accounts
    .filter((a) => a.type === 'savings' && !used.has(a.id))
    .map((a) => a.id);
  const recurringIds = recurring
    .filter((r) => r.template?.accountId && accountIds.includes(r.template.accountId))
    .map((r) => r.id);
  return { accountIds, recurringIds };
}
