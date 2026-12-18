import { addDays, differenceInCalendarDays, endOfMonth, format } from 'date-fns';

import {
  debtBalance,
  parseDateKey,
  savingsBalance,
  toDateKey,
  type BalanceEntry,
} from '@/lib/money';
import { PAY_SOON_DAYS } from '@/features/bills/logic';
import type { Account, Category, DateKey, Entry, EntryType, Goal, RecurringItem } from '@/types';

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
  if (days === 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  if (days > 1) return `Due in ${days} days`;
  return days === -1 ? '1 day late' : `${-days} days late`;
}

/** The small calendar badge: "DEC" and "18". */
export function dateBadge(date: DateKey): { month: string; day: string } {
  const parsed = parseDateKey(date);
  return { month: format(parsed, 'MMM').toUpperCase(), day: format(parsed, 'd') };
}

/** Entry types that bring money in (shown with +); everything else is money going out (-). */
const MONEY_IN: EntryType[] = ['income', 'savings_withdrawal', 'new_debt'];

/** The amount as Home shows it: +cents for money in, -cents for money out. */
export function signedAmount(entry: Pick<Entry, 'type' | 'amountCents'>): number {
  if (entry.type === 'adjustment') return entry.amountCents;
  return MONEY_IN.includes(entry.type) ? entry.amountCents : -entry.amountCents;
}

const TYPE_NAMES: Record<EntryType, string> = {
  expense: 'Expense',
  income: 'Income',
  debt_payment: 'Debt payment',
  savings_deposit: 'Savings',
  savings_withdrawal: 'From savings',
  new_debt: 'New debt',
  adjustment: 'Adjustment',
};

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
    TYPE_NAMES[entry.type];
  const who = names.members[entry.memberId]?.name;
  const note = entry.note?.trim();
  if (note) return { title: note, subtitle: who ? `${what} · ${who}` : what };
  return { title: what, subtitle: who ?? TYPE_NAMES[entry.type] };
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
