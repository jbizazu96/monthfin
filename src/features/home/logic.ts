import { addDays, differenceInCalendarDays, endOfMonth } from 'date-fns';

import { t } from '@/lib/i18n';
import {
  debtBalance,
  formatDate,
  formatMoney,
  monthInText,
  parseDateKey,
  savingsBalance,
  toDateKey,
  type BalanceEntry,
} from '@/lib/money';
import { PAY_SOON_DAYS } from '@/features/bills/logic';
import type { MonthProgress } from '@/features/goals/logic';
import type {
  Account,
  Category,
  DateKey,
  Entry,
  EntryType,
  Goal,
  MonthKey,
  RecurringItem,
} from '@/types';

/**
 * How far into next month "Bills coming up" looks (Josue's choice: 7 days, the same window in
 * which the Bills page offers "Pay").
 */
export const BILLS_AHEAD_DAYS = PAY_SOON_DAYS;

/**
 * Home's "Bills coming up" (Josue's rule): every bill and debt payment still due this month, plus
 * next month's within `days`, plus late ones; soonest first. Once next month starts, all of its
 * bills show. Paychecks are left out: they have their own payday popup.
 */
export function billsDueSoon(
  items: RecurringItem[],
  today: DateKey,
  days = BILLS_AHEAD_DAYS,
): RecurringItem[] {
  const parsed = parseDateKey(today);
  const monthEnd = toDateKey(endOfMonth(parsed));
  const week = toDateKey(addDays(parsed, days));
  const until = week > monthEnd ? week : monthEnd;
  return items
    .filter((item) => item.template && item.template.type !== 'income' && item.nextDate <= until)
    .sort((a, b) => a.nextDate.localeCompare(b.nextDate) || a.name.localeCompare(b.name));
}

/** "Due today", "Due tomorrow", "Due in 3 days", "1 day late", "5 days late". */
export function dueLabel(due: DateKey, today: DateKey): string {
  const days = differenceInCalendarDays(parseDateKey(due), parseDateKey(today));
  if (days === 0) return t('home.dueToday');
  if (days === 1) return t('home.dueTomorrow');
  if (days > 1) return t('home.dueIn', { count: days });
  return t('home.late', { count: -days });
}

/** The small calendar badge: "DEC" and "18". */
export function dateBadge(date: DateKey): { month: string; day: string } {
  const parsed = parseDateKey(date);
  return {
    month: formatDate(parsed, 'MMM').replace('.', '').toUpperCase(),
    day: formatDate(parsed, 'd'),
  };
}

/** Entry types that bring money in (shown with +); everything else is money going out (-). */
const MONEY_IN: EntryType[] = ['income', 'savings_withdrawal', 'new_debt', 'carry_over'];

/** The amount as Home shows it: +cents for money in, -cents for money out. */
export function signedAmount(entry: Pick<Entry, 'type' | 'amountCents'>): number {
  if (entry.type === 'adjustment') return entry.amountCents;
  return MONEY_IN.includes(entry.type) ? entry.amountCents : -entry.amountCents;
}

/** "Expense", "Debt payment", … in the person's language. */
export function entryTypeName(type: EntryType): string {
  return t(`entryTypes.${type}`);
}

/**
 * Title and subtitle of an entry row: "Groceries" / "Food · Maria".
 * The note is the title when there is one; otherwise the category or account name.
 */
export function entryLabels(
  entry: Pick<Entry, 'type' | 'note' | 'categoryId' | 'accountId' | 'memberId'>,
  names: {
    categories: Record<string, Pick<Category, 'name'>>;
    accounts: Record<string, { name: string }>;
    members: Record<string, { name: string }>;
  },
): { title: string; subtitle: string } {
  const what =
    (entry.categoryId && names.categories[entry.categoryId]?.name) ||
    (entry.accountId && names.accounts[entry.accountId]?.name) ||
    entryTypeName(entry.type);
  const who = names.members[entry.memberId]?.name;
  const note = entry.note?.trim();
  if (note) return { title: note, subtitle: who ? `${what} · ${who}` : what };
  return { title: what, subtitle: who ?? entryTypeName(entry.type) };
}

/** How much of the income is spent, 0 to 1, for the bar on the Home card. */
export function spentShare(incomeCents: number, spentCents: number): number {
  if (incomeCents <= 0) return spentCents > 0 ? 1 : 0;
  return Math.min(Math.max(spentCents / incomeCents, 0), 1);
}

export interface GoalProgress {
  /** Saved so far (savings goal) or paid off so far (pay-off goal). */
  doneCents: number;
  targetCents: number;
  /** 0 to 1. */
  share: number;
}

/**
 * How far along a goal is. A savings goal counts its savings account's balance; a pay-off goal
 * counts how much of the target is already paid (target minus the debt left). A goal without
 * an account yet has $0 so far.
 */
export function goalProgress(
  goal: Pick<Goal, 'type' | 'targetCents' | 'accountId'>,
  accounts: Pick<Account, 'id' | 'openingBalanceCents'>[],
  entries: BalanceEntry[],
): GoalProgress {
  const account = accounts.find((a) => a.id === goal.accountId);
  let done = 0;
  if (account) {
    done =
      goal.type === 'save'
        ? savingsBalance(account, entries)
        : goal.targetCents - debtBalance(account, entries);
  }
  const doneCents = Math.max(0, Math.min(done, goal.targetCents));
  const share = goal.targetCents > 0 ? doneCents / goal.targetCents : 0;
  return { doneCents, targetCents: goal.targetCents, share };
}

/** Good morning / afternoon / evening (Home's hello and Coach's welcome). */
export function greeting(hour: number): string {
  if (hour < 12) return t('home.morning');
  if (hour < 18) return t('home.afternoon');
  return t('home.evening');
}

/** The bar on Home's money card and the line under it. */
export interface HeroBar {
  /** 0 to 1: how much of the income is used (spent and saved). */
  share: number;
  /** More went out than came in: the bar and the line turn red. */
  over: boolean;
  /** "$1,038 of $1,500 income used", "$450 more than came in", or null with nothing yet. */
  line: string | null;
}

/**
 * Money out (spending plus savings, like the bar always counted) against the month's income.
 * Over when more went out than came in, income or not.
 */
export function heroBar(incomeCents: number, outCents: number, carriedCents = 0): HeroBar {
  // Money carried over from last month is there to use too, though it isn't income.
  const inCents = incomeCents + Math.max(0, carriedCents);
  const share = spentShare(inCents, outCents);
  const whole = (cents: number) => formatMoney(cents, { whole: true });
  if (outCents > inCents) {
    return {
      share,
      over: true,
      line: t('home.barOver', { amount: whole(outCents - inCents) }),
    };
  }
  if (inCents <= 0) return { share, over: false, line: null };
  return {
    share,
    over: false,
    line:
      carriedCents > 0
        ? t('home.barUsedCarry', {
            used: whole(outCents),
            total: whole(inCents),
            carried: whole(carriedCents),
          })
        : t('home.barUsed', { used: whole(outCents), income: whole(incomeCents) }),
  };
}

export interface TodayTotals {
  /** Spending: expenses and debt payments. */
  outCents: number;
  /** Put into savings (not spending). */
  savedCents: number;
  /** Income. */
  inCents: number;
}

/**
 * Today's entries in three totals, for "Today · $650 out · $588 saved · $450 in". Like the
 * month's math: savings aren't spending, and borrowed money isn't income.
 */
export function todayTotals(entries: Pick<Entry, 'type' | 'amountCents'>[]): TodayTotals {
  const totals: TodayTotals = { outCents: 0, savedCents: 0, inCents: 0 };
  for (const entry of entries) {
    if (entry.type === 'expense' || entry.type === 'debt_payment') {
      totals.outCents += entry.amountCents;
    } else if (entry.type === 'savings_deposit') totals.savedCents += entry.amountCents;
    else if (entry.type === 'income') totals.inCents += entry.amountCents;
  }
  return totals;
}

/** "$650 out · $588 saved · $450 in", leaving out the parts with nothing; null when all are $0. */
export function todayLine(totals: TodayTotals): string | null {
  const whole = (cents: number) => formatMoney(cents, { whole: true });
  const parts: string[] = [];
  if (totals.outCents > 0) parts.push(t('home.todayOut', { amount: whole(totals.outCents) }));
  if (totals.savedCents > 0) parts.push(t('home.todaySaved', { amount: whole(totals.savedCents) }));
  if (totals.inCents > 0) parts.push(t('home.todayIn', { amount: whole(totals.inCents) }));
  return parts.length > 0 ? parts.join(' · ') : null;
}

/** The small chip on a Home goal card. */
export interface GoalChip {
  tone: 'good' | 'warn';
  text: string;
}

/**
 * "Reached", "On track", "Needs $80 more a month" (a savings goal behind its pace) or "Behind"
 * (a pay-off goal whose debt won't be gone by then at this payment).
 */
export function goalChip(
  goal: Pick<Goal, 'type'>,
  status: {
    reached: boolean;
    onTrack: boolean;
    paceCents: number;
    plannedCents: number;
    progress?: Pick<MonthProgress, 'month' | 'addedCents' | 'dueCents'>;
    freeMonth?: MonthKey | null;
  },
): GoalChip {
  if (status.reached) return { tone: 'good', text: t('home.goalChipReached') };
  if (status.onTrack && status.progress && status.progress.addedCents > 0) {
    return {
      tone: 'good',
      text: t('goals.partAdded', {
        added: formatMoney(status.progress.addedCents, { whole: true }),
        amount: formatMoney(status.progress.dueCents, { whole: true }),
        month: monthInText(status.progress.month, 'MMMM'),
      }),
    };
  }
  if (status.onTrack) return { tone: 'good', text: t('home.goalChipOnTrack') };
  if (goal.type === 'save' && status.paceCents > status.plannedCents) {
    return {
      tone: 'warn',
      text: t('home.goalChipMore', {
        amount: formatMoney(status.paceCents - status.plannedCents, { whole: true }),
      }),
    };
  }
  // A debt behind its goal: when it's really gone at this pace.
  if (goal.type === 'pay_off' && status.freeMonth) {
    return {
      tone: 'warn',
      text: t('home.goalChipDoneBy', { month: monthInText(status.freeMonth, 'MMM yyyy') }),
    };
  }
  return { tone: 'warn', text: t('home.goalChipBehind') };
}

/** One question from the list, a different one each time Home opens (`turn` counts the opens). */
export function rotatingQuestion(questions: string[], turn: number): string | null {
  if (questions.length === 0) return null;
  const index = ((turn % questions.length) + questions.length) % questions.length;
  return questions[index];
}

/**
 * Home's goals, those with money in them already (saved or paid off) first, each group in its
 * usual order (Josue's rule), so the first cards show progress.
 */
export function goalsWithMoneyFirst<T extends { status: { doneCents: number } }>(rows: T[]): T[] {
  return [
    ...rows.filter((row) => row.status.doneCents > 0),
    ...rows.filter((row) => row.status.doneCents <= 0),
  ];
}

/**
 * The goals Home shows (Josue's rules): savings goals whose amount for this month is already in,
 * and those whose start month hasn't come, leave Home (they stay on the Goals page); the rest,
 * money first. `allCovered` when nothing is left to show and at least one goal is covered.
 */
export function homeGoals<
  T extends {
    status: { doneCents: number; progress?: { covered: boolean; notStarted?: boolean } };
  },
>(rows: T[]): { shown: T[]; allCovered: boolean } {
  const shown = goalsWithMoneyFirst(
    rows.filter((row) => !row.status.progress?.covered && !row.status.progress?.notStarted),
  );
  return {
    shown,
    allCovered: shown.length === 0 && rows.some((row) => row.status.progress?.covered),
  };
}
