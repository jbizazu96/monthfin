import type { Account, Cents, DateKey, MonthKey } from '@/types';

import { debtBalance, type BalanceEntry } from './balances';
import { addMonthsToKey, monthOfDateKey } from './dates';

/**
 * Interest on debts (Josue's request): banks add interest every month, so a $619 payment only
 * takes about $579 off a 4.45% car loan. MonthFin adds an estimate of each finished month's
 * interest to every debt with a rate, so "left to pay" and the debt-free dates stay close to
 * the bank's. Saved as an `adjustment` entry with a fixed id (one per debt and month), so two
 * phones can never add the same month twice. The monthly check-in lets people type what the
 * bank says to match it exactly.
 */

/** Interest is added from this month on (the month the feature came out), never before. */
export const INTEREST_FROM: MonthKey = '2026-12';

/** At most this many months are filled in at once (a phone that wasn't opened for a while). */
const MAX_MONTHS = 24;

const PREFIX = 'interest-';

/** The fixed id of a debt's interest for one month: "interest-<account>-2026-12". */
export function interestEntryId(accountId: string, month: MonthKey): string {
  return `${PREFIX}${accountId}-${month}`;
}

/** Whether an entry is interest MonthFin added (shown on the debt's page, not in entry lists). */
export function isAutoInterest(entry: { id: string }): boolean {
  return entry.id.startsWith(PREFIX);
}

function daysInMonth(month: MonthKey): number {
  const [year, m] = month.split('-').map(Number);
  return new Date(year, m, 0).getDate();
}

/** The last day of a month: '2026-12-31'. */
export function lastDayOf(month: MonthKey): DateKey {
  return `${month}-${String(daysInMonth(month)).padStart(2, '0')}`;
}

export interface InterestToAdd {
  id: string;
  month: MonthKey;
  /** The last day of the month: the interest counts from then. */
  date: DateKey;
  amountCents: Cents;
}

type InterestAccount = Pick<Account, 'id' | 'openingBalanceCents' | 'type'> &
  Partial<Pick<Account, 'openedOn' | 'interestRate'>>;
type InterestEntry = BalanceEntry & { id?: string; date?: DateKey };

/**
 * The interest still to add to one debt: one amount for each finished month (from the month it
 * was added, and from INTEREST_FROM) that doesn't have one yet. Each month's interest is the
 * balance when the month started (the debt's starting amount in its first month, for the days
 * left in that month) times the yearly rate / 12, rounded to the cent; none for a month that
 * ended paid off. Months already added
 * keep their amount, so changing the rate later only changes the months after. Nothing for
 * savings, a debt with no rate, or a month that started at $0 or less.
 */
export function missingInterest(
  account: InterestAccount,
  entries: InterestEntry[],
  today: DateKey,
): InterestToAdd[] {
  const rate = account.interestRate ?? 0;
  if (account.type === 'savings' || !(rate > 0)) return [];
  const opened = account.openedOn ?? today;
  const openedMonth = monthOfDateKey(opened);
  const thisMonth = monthOfDateKey(today);
  let month = openedMonth < INTEREST_FROM ? INTEREST_FROM : openedMonth;
  const earliest = addMonthsToKey(thisMonth, -MAX_MONTHS);
  if (month < earliest) month = earliest;

  const mine = entries.filter((entry) => entry.accountId === account.id);
  const done = new Set(mine.map((entry) => entry.id).filter((id): id is string => !!id));
  const added: InterestEntry[] = [];
  const out: InterestToAdd[] = [];
  for (; month < thisMonth; month = addMonthsToKey(month, 1)) {
    const id = interestEntryId(account.id, month);
    if (done.has(id)) continue;
    const first = `${month}-01`;
    // The balance when the month started: everything dated before it, this phone's new
    // interest included. In the month the debt was added, its starting amount.
    const start =
      month === openedMonth
        ? debtBalance(
            account,
            [...mine, ...added].filter((e) => !!e.date && e.date < opened),
          )
        : debtBalance(
            account,
            [...mine, ...added].filter((e) => !!e.date && e.date < first),
          );
    // Paid off by the month's end (or started at $0): no interest, so a paid-off debt stays
    // paid off.
    const next = `${addMonthsToKey(month, 1)}-01`;
    const end = debtBalance(
      account,
      [...mine, ...added].filter((e) => !!e.date && e.date < next),
    );
    if (start <= 0 || end <= 0) continue;
    const days = daysInMonth(month);
    // The first month counts only the days it had the debt (added on the 20th: 12 of 31).
    const share = month === openedMonth ? (days - Number(opened.slice(8)) + 1) / days : 1;
    const amountCents = Math.round(((start * rate) / 100 / 12) * share);
    if (amountCents <= 0) continue;
    const date = lastDayOf(month);
    out.push({ id, month, date, amountCents });
    added.push({ id, type: 'adjustment', amountCents, accountId: account.id, date });
  }
  return out;
}

/**
 * "Left to pay" with the interest that will be added at the next sync already counted, so a
 * page never shows a balance that jumps a moment later (the monthly check-in uses it to
 * compare with the bank).
 */
export function balanceWithInterest(
  account: InterestAccount,
  entries: InterestEntry[],
  today: DateKey,
): Cents {
  const extra = missingInterest(account, entries, today).reduce((sum, i) => sum + i.amountCents, 0);
  return debtBalance(account, entries) + extra;
}
