import type { Account, Cents, DateKey, Entry, MonthKey } from '@/types';

import {
  debtBalance,
  isDebtAccount,
  inStartingAmount,
  savingsBalance,
  type BalanceAccount,
  type BalanceEntry,
} from './balances';
import { addMonthsToKey, monthOfDateKey } from './dates';
import { simulatePayoff } from './payoff';

/** A balance-changing entry with its date, for balances over time. */
export type DatedBalanceEntry = BalanceEntry & Pick<Entry, 'date'>;

/** The last possible date of a month as text; every real date in the month sorts at or before it. */
function monthEndKey(month: MonthKey): DateKey {
  return `${month}-31`;
}

/**
 * An account's balance at the end of a month. Before the month it was added, the line walks back
 * from its starting amount (Josue's rule): a goal added in December with $2,000 and a $500
 * deposit dated in November shows $1,500 for November, so the chart climbs where the money went
 * in instead of staying flat.
 */
function balanceAtMonthEnd(
  account: BalanceAccount,
  entries: DatedBalanceEntry[],
  month: MonthKey,
  balance: (account: BalanceAccount, entries: BalanceEntry[]) => Cents,
): Cents {
  const opened = account.openedOn;
  if (!opened || month >= monthOfDateKey(opened)) {
    return balance(
      account,
      entries.filter((e) => e.date <= monthEndKey(month)),
    );
  }
  // What the entries from that month up to the day it was added did, taken back out.
  const since = entries.filter(
    (e) => e.accountId === account.id && e.date >= `${month}-01` && e.date < opened,
  );
  return account.openingBalanceCents - balance({ id: account.id, openingBalanceCents: 0 }, since);
}

/** The first month an account counts in: when it was added, or an earlier month it has entries in. */
function firstMonth(account: BalanceAccount, entries: DatedBalanceEntry[]): MonthKey | null {
  if (!account.openedOn) return null;
  return entries
    .filter((e) => e.accountId === account.id)
    .reduce(
      (first, e) => (monthOfDateKey(e.date) < first ? monthOfDateKey(e.date) : first),
      monthOfDateKey(account.openedOn),
    );
}

/** A debt's balance at the end of each month (entries dated after a month don't count for it). */
export function debtBalanceHistory(
  account: BalanceAccount,
  entries: DatedBalanceEntry[],
  months: MonthKey[],
): Cents[] {
  return months.map((month) => balanceAtMonthEnd(account, entries, month, debtBalance));
}

/** Total debt at the end of each month, counting only debts already there by then. */
export function totalDebtHistory(
  accounts: (BalanceAccount & Pick<Account, 'type' | 'openedOn'>)[],
  entries: DatedBalanceEntry[],
  months: MonthKey[],
): Cents[] {
  return totalHistory(accounts.filter(isDebtAccount), entries, months, debtBalance);
}

/** All savings accounts together at the end of each month (accounts not there yet count as 0). */
export function totalSavingsHistory(
  accounts: (BalanceAccount & Pick<Account, 'type' | 'openedOn'>)[],
  entries: DatedBalanceEntry[],
  months: MonthKey[],
): Cents[] {
  return totalHistory(
    accounts.filter((account) => account.type === 'savings'),
    entries,
    months,
    savingsBalance,
  );
}

function totalHistory(
  accounts: (BalanceAccount & Pick<Account, 'openedOn'>)[],
  entries: DatedBalanceEntry[],
  months: MonthKey[],
  balance: (account: BalanceAccount, entries: BalanceEntry[]) => Cents,
): Cents[] {
  const starts = accounts.map((account) => firstMonth(account, entries) ?? '');
  return months.map((month) =>
    accounts.reduce(
      (sum, account, i) =>
        month >= starts[i] ? sum + balanceAtMonthEnd(account, entries, month, balance) : sum,
      0,
    ),
  );
}

/** Payments made toward one debt on or after `from`. */
export function paidSince(accountId: string, entries: DatedBalanceEntry[], from: DateKey): Cents {
  return entries
    .filter((e) => e.accountId === accountId && e.type === 'debt_payment' && e.date >= from)
    .reduce((sum, e) => sum + e.amountCents, 0);
}

/** Everything owed on a debt so far: the balance it started with plus anything borrowed since. */
export function originalDebt(account: BalanceAccount, entries: BalanceEntry[]): Cents {
  return entries
    .filter(
      (e) => e.accountId === account.id && e.type === 'new_debt' && !inStartingAmount(account, e),
    )
    .reduce((sum, e) => sum + e.amountCents, account.openingBalanceCents);
}

/** How much of a debt is paid off, 0 to 1. A debt that started at $0 counts as paid. */
export function paidOffShare(account: BalanceAccount, entries: BalanceEntry[]): number {
  const original = originalDebt(account, entries);
  if (original <= 0) return 1;
  const share = 1 - debtBalance(account, entries) / original;
  return Math.min(Math.max(share, 0), 1);
}

/**
 * The next 10% step of a debt paid off and how far away it is: "Next milestone: 30%, just $165
 * away". null once it is all paid.
 */
export function nextMilestone(
  share: number,
  originalCents: Cents,
): { percent: number; awayCents: Cents } | null {
  if (originalCents <= 0) return null;
  // Work in whole cents so floating point can't make 30% look like 29.99%.
  const paidCents = Math.round(share * originalCents);
  const percent = Math.floor((paidCents * 10) / originalCents) * 10 + 10;
  if (percent > 100) return null;
  return { percent, awayCents: Math.ceil((percent * originalCents) / 100) - paidCents };
}

/**
 * When one debt is paid off paying `monthlyCents` a month (plus `extraCents`), counting from
 * `currentMonth`. null when the payment never gets ahead of the interest.
 */
export function payoffMonth(
  debt: { balanceCents: Cents; apr?: number; monthlyCents: Cents },
  currentMonth: MonthKey,
  extraCents: Cents = 0,
): MonthKey | null {
  const plan = simulatePayoff(
    [
      {
        id: 'debt',
        balanceCents: debt.balanceCents,
        apr: debt.apr,
        minPaymentCents: debt.monthlyCents,
      },
    ],
    extraCents,
  );
  return plan ? addMonthsToKey(currentMonth, plan.months) : null;
}

/** How many finished months the "really paid" average looks back. */
export const PAID_AVERAGE_MONTHS = 3;

/**
 * What a debt was really paid a month: the average of its logged payments over the last
 * `PAID_AVERAGE_MONTHS` finished months (only months since it was added; a month with no
 * payment counts as $0). null before it has a finished month, so the set payment is used then.
 * Activity's debt-free dates use this (Josue's rule: what's really paid, not the plan).
 */
export function averagePaid(
  account: Pick<Account, 'id' | 'openedOn'>,
  entries: DatedBalanceEntry[],
  currentMonth: MonthKey,
): Cents | null {
  const opened = monthOfDateKey(account.openedOn);
  const months = Array.from({ length: PAID_AVERAGE_MONTHS }, (_, i) =>
    addMonthsToKey(currentMonth, -1 - i),
  ).filter((month) => month >= opened);
  if (months.length === 0) return null;
  const paid = entries
    .filter(
      (e) =>
        e.accountId === account.id &&
        e.type === 'debt_payment' &&
        months.includes(monthOfDateKey(e.date)),
    )
    .reduce((sum, e) => sum + e.amountCents, 0);
  return Math.round(paid / months.length);
}
