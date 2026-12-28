import { addDays } from 'date-fns';

import {
  addMonthsToKey,
  averagePaid,
  debtBalance,
  formatDate,
  isDebtAccount,
  monthOfDateKey,
  monthsBetween,
  nextMilestone,
  nextPayday,
  originalDebt,
  paidOffShare,
  parseDateKey,
  payoffMonth,
  toDateKey,
} from '@/lib/money';
import type { Account, Cents, DateKey, Entry, MonthKey, RecurringItem } from '@/types';
import { t } from '@/lib/i18n';

/** The what-if choices on the debt-free card: what they pay now, then $100 and $200 more. */
export const WHAT_IF_EXTRAS: Cents[] = [0, 10000, 20000];

/** A manual payment counts as a repeating bill when that bill is due within this many days. */
export const COVERS_BILL_DAYS = 14;

/** The repeating monthly payment set up for a debt, if there is one. */
export function repeatingPayment(
  recurring: RecurringItem[],
  accountId: string,
): RecurringItem | undefined {
  return recurring.find(
    (item) => item.template?.type === 'debt_payment' && item.template.accountId === accountId,
  );
}

/** What they pay each month: the repeating payment if set, else the minimum payment, else 0. */
export function monthlyPayment(account: Account, recurring: RecurringItem[]): Cents {
  return (
    repeatingPayment(recurring, account.id)?.template.amountCents ?? account.minPaymentCents ?? 0
  );
}

/** How far back the debt page's chart and "paid off since" go (this month included). */
export const DEBT_HISTORY_MONTHS = 12;

/**
 * The months on the debt page's chart: the last 12 (this one included), or from the month the
 * debt was added, if later. Not the calendar year: on January 1st it would have dropped
 * December and shown one month.
 */
export function balanceMonths(openedOn: DateKey, currentMonth: MonthKey): MonthKey[] {
  const earliest = addMonthsToKey(currentMonth, 1 - DEBT_HISTORY_MONTHS);
  const opened = monthOfDateKey(openedOn);
  const first = opened > earliest ? opened : earliest;
  const count = monthsBetween(first, currentMonth) + 1;
  return Array.from({ length: Math.max(count, 1) }, (_, i) => addMonthsToKey(first, i));
}

/** The date "paid off since …" counts from: the first of those 12 months, or the day it was added. */
export function paidSinceDate(openedOn: DateKey, currentMonth: MonthKey): DateKey {
  const earliest = `${addMonthsToKey(currentMonth, 1 - DEBT_HISTORY_MONTHS)}-01`;
  return openedOn > earliest ? openedOn : earliest;
}

/** This debt's payments, newest first. */
export function paymentsFor(entries: Entry[], accountId: string): Entry[] {
  return entries
    .filter((e) => e.accountId === accountId && e.type === 'debt_payment')
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0),
    );
}

/**
 * The debt page's list, newest first: payments, the interest MonthFin added each month (see
 * `isAutoInterest`), and corrections (matched to the bank in the check-in).
 */
export function debtHistory(entries: Entry[], accountId: string): Entry[] {
  const interest = entries.filter((e) => e.accountId === accountId && e.type === 'adjustment');
  return [...paymentsFor(entries, accountId), ...interest].sort(
    (a, b) =>
      b.date.localeCompare(a.date) || (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0),
  );
}

/** "Paying $350 a month…" options: the month each choice finishes, and how much sooner. */
export interface WhatIf {
  extraCents: Cents;
  monthlyCents: Cents;
  month: MonthKey | null;
  monthsSooner: number;
}

export function whatIfs(
  balanceCents: Cents,
  apr: number | undefined,
  monthlyCents: Cents,
  currentMonth: MonthKey,
): WhatIf[] {
  const debt = { balanceCents, apr, monthlyCents };
  const base = payoffMonth(debt, currentMonth);
  return WHAT_IF_EXTRAS.map((extraCents) => {
    const month = payoffMonth(debt, currentMonth, extraCents);
    return {
      extraCents,
      monthlyCents: monthlyCents + extraCents,
      month,
      monthsSooner: base && month ? monthsBetween(month, base) : 0,
    };
  });
}

/** One debt for the Activity list. */
export interface DebtRow {
  account: Account;
  leftCents: Cents;
  debtFreeMonth: MonthKey | null;
  /** How much of it is paid off, 0 to 1 (`paidOffShare`): the bar under its name. */
  share: number;
  /** What the debt-free month assumes it gets each month (`debtPace`). */
  paceCents: Cents;
  /** Whether `paceCents` is the real average paid, or the set payment (no finished month yet). */
  real: boolean;
}

/**
 * What a debt really gets each month (Josue's rule: Activity follows what's really paid, not
 * the plan): the average paid over the last finished months, else, for a debt with no finished
 * month yet, its set payment (repeating payment or minimum).
 */
export function debtPace(
  account: Account,
  entries: Entry[],
  recurring: RecurringItem[],
  currentMonth: MonthKey,
): { cents: Cents; real: boolean } {
  const average = averagePaid(account, entries, currentMonth);
  return average === null
    ? { cents: monthlyPayment(account, recurring), real: false }
    : { cents: average, real: true };
}

export function debtRows(
  accounts: Account[],
  entries: Entry[],
  recurring: RecurringItem[],
  currentMonth: MonthKey,
): DebtRow[] {
  return accounts
    .filter(isDebtAccount)
    .map((account) => {
      const leftCents = Math.max(0, debtBalance(account, entries));
      const pace = debtPace(account, entries, recurring, currentMonth);
      return {
        account,
        leftCents,
        share: paidOffShare(account, entries),
        paceCents: pace.cents,
        real: pace.real,
        debtFreeMonth: payoffMonth(
          { balanceCents: leftCents, apr: account.interestRate, monthlyCents: pace.cents },
          currentMonth,
        ),
      };
    })
    .sort((a, b) => b.leftCents - a.leftCents || a.account.name.localeCompare(b.account.name));
}

/** One debt's payments in a month, for Activity's "Where your debt payments went" donut. */
export interface DebtPaid {
  account: Account;
  cents: Cents;
}

/**
 * What was paid to each debt in `month`, biggest first (debts with nothing paid left out).
 * The donut shows only with 2 or more: one debt is already the whole month.
 */
export function debtPaymentsIn(accounts: Account[], entries: Entry[], month: MonthKey): DebtPaid[] {
  return accounts
    .filter(isDebtAccount)
    .map((account) => ({
      account,
      cents: entries
        .filter((e) => e.type === 'debt_payment' && e.accountId === account.id && e.month === month)
        .reduce((sum, e) => sum + e.amountCents, 0),
    }))
    .filter((paid) => paid.cents > 0)
    .sort((a, b) => b.cents - a.cents || a.account.name.localeCompare(b.account.name));
}

/** Everything on the "Payment saved" screen, from the balances after the payment. */
export interface PaymentResult {
  beforeCents: Cents;
  afterCents: Cents;
  totalBeforeCents: Cents;
  totalAfterCents: Cents;
  share: number;
  milestone: { percent: number; awayCents: Cents } | null;
}

export function paymentResult(
  account: Account,
  accounts: Account[],
  entries: Entry[],
  amountCents: Cents,
): PaymentResult {
  const afterCents = debtBalance(account, entries);
  const totalAfterCents = accounts
    .filter(isDebtAccount)
    .reduce((sum, a) => sum + debtBalance(a, entries), 0);
  const share = paidOffShare(account, entries);
  return {
    beforeCents: afterCents + amountCents,
    afterCents,
    totalBeforeCents: totalAfterCents + amountCents,
    totalAfterCents,
    share,
    milestone: nextMilestone(share, originalDebt(account, entries)),
  };
}

/** A new monthly repeat from a payment made on `date`: same day each month, next one next month. */
export function repeatFrom(date: DateKey): { dueDay: number; nextDate: DateKey } {
  const dueDay = parseDateKey(date).getDate();
  return { dueDay, nextDate: nextPayday(date, 'monthly', dueDay) };
}

/** Whether a manual payment on `date` takes the place of the repeating bill's next payment. */
export function paymentCoversBill(item: RecurringItem, date: DateKey): boolean {
  return item.nextDate <= toDateKey(addDays(parseDateKey(date), COVERS_BILL_DAYS));
}

/** "Jan 27". */
export function shortDate(date: DateKey): string {
  return formatDate(parseDateKey(date), t('dates.monthDay'));
}
