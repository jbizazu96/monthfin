import { addDays, differenceInCalendarDays } from 'date-fns';

import { dueDatesInMonth, paidThisItem } from '@/features/bills/logic';
import type { BillReminder, PaydayReminder } from '@/lib/notifications';
import { monthOfDateKey, parseDateKey, toDateKey } from '@/lib/money';
import type { Cents, DateKey, Entry, MonthKey, RecurringItem } from '@/types';

/** Paychecks whose payday has come and that still need their real amount, oldest first. */
export function duePaychecks(items: RecurringItem[], today: DateKey): RecurringItem[] {
  return items
    .filter((item) => item.template?.type === 'income' && item.remind && item.nextDate <= today)
    .sort((a, b) => a.nextDate.localeCompare(b.nextDate) || a.name.localeCompare(b.name));
}

/**
 * Paychecks just made in onboarding (in memory: the popup asks about them right away). Their
 * last paycheck, when it came last month, counts in this month by default: it pays for it.
 */
const firstPaydays = new Set<string>();

export function markFirstPayday(recurringId: string): void {
  firstPaydays.add(recurringId);
}

export function isFirstPayday(recurringId: string): boolean {
  return firstPaydays.has(recurringId);
}

/**
 * Which month a paycheck can count in: its own month, or this month when it came in an earlier
 * month (a paycheck on Nov 30 often pays for December). Null when there is no choice.
 */
export function countInChoices(paidOn: DateKey, today: DateKey): [MonthKey, MonthKey] | null {
  const paidMonth = monthOfDateKey(paidOn);
  const thisMonth = monthOfDateKey(today);
  return paidMonth < thisMonth ? [paidMonth, thisMonth] : null;
}

/** The date to record: the day it came, or the 1st of the month picked to count it in. */
export function recordedPayDate(paidOn: DateKey, countIn: MonthKey): DateKey {
  return monthOfDateKey(paidOn) === countIn ? paidOn : `${countIn}-01`;
}

/** Which day chips "Paid on" offers: back from today to a few days before the expected day. */
export function paidOnDays(expected: DateKey, today: DateKey): number {
  const late = differenceInCalendarDays(parseDateKey(today), parseDateKey(expected));
  return Math.min(Math.max(late + 4, 7), 62);
}

/** What the phone should remind about, from the household's recurring items. */
export function reminderInputs(items: RecurringItem[]): {
  bills: BillReminder[];
  paydays: PaydayReminder[];
} {
  const bills: BillReminder[] = [];
  const paydays: PaydayReminder[] = [];
  for (const item of items) {
    if (!item.remind || !item.template) continue;
    if (item.template.type === 'income') {
      paydays.push({ nextDate: item.nextDate, frequency: item.frequency, dueDay: item.dueDay });
    } else {
      bills.push({
        name: item.name,
        nextDate: item.nextDate,
        frequency: item.frequency,
        dueDay: item.dueDay,
      });
    }
  }
  return { bills, paydays };
}

/** "Enter" on the Paychecks page opens this many days before a payday (Josue's rule). */
export const ENTER_DAYS_BEFORE = 2;

/**
 * One payday of a paycheck in a month:
 * - received: logged (the real amount and date, and who logged it)
 * - missed: its day has passed and it isn't logged yet
 * - today / coming: still ahead
 * Only received paydays have an amount: pay changes with hours worked, so the page never guesses
 * one (Josue's rule). Paydays behind the paycheck's next date with nothing logged are left out,
 * like on Bills: the app can't tell "No paycheck this time" from a payday before it was added.
 */
export type PaycheckState = 'received' | 'missed' | 'today' | 'coming';

export interface PaycheckLine {
  date: DateKey;
  /** What came in (received only). */
  amountCents: Cents | null;
  state: PaycheckState;
  /** The entry that recorded it (received only). */
  entry?: Entry;
  /** "Enter": only the paycheck's next payday, from ENTER_DAYS_BEFORE days before it. */
  canEnter: boolean;
}

export interface PaycheckSummary {
  item: RecurringItem;
  lines: PaycheckLine[];
  /** The last one received this month. */
  last: PaycheckLine | null;
  /** The next payday still to come (today or later), even when it falls in a later month. */
  next: { date: DateKey; inMonth: boolean } | null;
}

/**
 * The Paychecks page (Josue's request): each repeating income's paydays in `month`, so people
 * can see what came in, what's coming and spot one they forgot to log. Soonest next payday first.
 */
export function paychecksForMonth(
  items: RecurringItem[],
  entries: Entry[],
  month: MonthKey,
  today: DateKey,
): PaycheckSummary[] {
  const first = `${month}-01`;
  const enterFrom = toDateKey(addDays(parseDateKey(today), ENTER_DAYS_BEFORE));
  const summaries: PaycheckSummary[] = [];
  for (const item of items) {
    if (item.template?.type !== 'income') continue;
    const payments = entries
      .filter((e) => e.month === month && e.type === 'income' && paidThisItem(e, item))
      .sort((a, b) => a.date.localeCompare(b.date));
    const dates = dueDatesInMonth(item, month);
    // A payday from last month that still isn't logged shows in this month's list.
    if (item.nextDate < first && month === monthOfDateKey(today)) dates.unshift(item.nextDate);
    const lines: PaycheckLine[] = payments.map((entry) => ({
      date: entry.date,
      amountCents: entry.amountCents,
      state: 'received' as const,
      entry,
      canEnter: false,
    }));
    for (const date of dates) {
      if (date < item.nextDate) continue; // Logged (above), skipped or before it was added.
      const state: PaycheckState = date < today ? 'missed' : date === today ? 'today' : 'coming';
      lines.push({
        date,
        amountCents: null,
        state,
        canEnter: date === item.nextDate && date <= enterFrom,
      });
    }
    lines.sort((a, b) => a.date.localeCompare(b.date));

    const received = lines.filter((l) => l.state === 'received');
    const upcoming = lines.find((l) => l.state === 'today' || l.state === 'coming');
    const next = upcoming
      ? { date: upcoming.date, inMonth: true }
      : item.nextDate >= today
        ? { date: item.nextDate, inMonth: false }
        : null;
    summaries.push({ item, lines, last: received.at(-1) ?? null, next });
  }
  return summaries.sort(
    (a, b) =>
      (a.next?.date ?? '9999').localeCompare(b.next?.date ?? '9999') ||
      a.item.name.localeCompare(b.item.name),
  );
}

/** The month's money in for the top of the page: paychecks, other income, the total. */
export function incomeTotals(
  summaries: PaycheckSummary[],
  others: Entry[],
): { paychecksCents: Cents; otherCents: Cents; totalCents: Cents; missed: number } {
  let paychecksCents = 0;
  let missed = 0;
  for (const { lines } of summaries) {
    for (const line of lines) {
      if (line.state === 'received') paychecksCents += line.amountCents ?? 0;
      if (line.state === 'missed') missed++;
    }
  }
  const otherCents = others.reduce((sum, e) => sum + e.amountCents, 0);
  return { paychecksCents, otherCents, totalCents: paychecksCents + otherCents, missed };
}

/** Income logged in `month` that isn't one of the repeating paychecks (a bonus, a refund...). */
export function otherIncome(items: RecurringItem[], entries: Entry[], month: MonthKey): Entry[] {
  const paychecks = items.filter((item) => item.template?.type === 'income');
  return entries
    .filter(
      (e) =>
        e.month === month &&
        e.type === 'income' &&
        !paychecks.some((item) => paidThisItem(e, item)),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** The next payday across all paychecks, for the Profile row ("Dec 19"); null without any. */
export function soonestPayday(items: RecurringItem[], today: DateKey): DateKey | null {
  const dates = items
    .filter((item) => item.template?.type === 'income' && item.nextDate >= today)
    .map((item) => item.nextDate)
    .sort();
  return dates[0] ?? null;
}
