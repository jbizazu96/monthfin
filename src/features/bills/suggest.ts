import { addDays, addMonths, differenceInCalendarDays } from 'date-fns';

import { nextMonthlyDate } from '@/features/onboarding/plan';
import { addMonthsToKey, parseDateKey, toDateKey } from '@/lib/money';
import type { Cents, DateKey, Entry, MonthKey, RecurringItem } from '@/types';
import { t } from '@/lib/i18n';

/**
 * "Looks like a monthly bill" (Josue's rule): when the same spending shows up two months in a
 * row, Home asks once whether to make it a repeating bill, so nobody types it twice.
 */

/** Same day of the month, give or take this many days (rent paid on the 1st or the 3rd). */
export const BILL_DAY_SLACK = 5;
/** With the same note, amounts this close count as the same bill (a phone bill moves a bit). */
export const BILL_AMOUNT_SLACK = 0.15;
/** "Not now" hides a suggestion for this many days. */
export const BILL_HINT_SNOOZE_DAYS = 90;

export interface BillSuggestion {
  /** Stays the same month to month, so "Not now" can remember it. */
  key: string;
  name: string;
  categoryId: string;
  amountCents: Cents;
  /** Day of the month it's paid on (from the latest time). */
  dueDay: number;
  /** The two dates it was paid on, older first. */
  dates: [DateKey, DateKey];
  /** The next time it's due: the first date on `dueDay` after today and after the latest one. */
  nextDate: DateKey;
}

const normal = (note: string | undefined) => (note ?? '').trim().toLowerCase();

/** A bill named after an expense's note: "rent oak st" -> "Rent oak st" (60 characters). */
export function billName(note: string): string {
  const text = note.trim();
  return (text.charAt(0).toUpperCase() + text.slice(1)).slice(0, 60);
}

/**
 * How many days apart two payments are from being exactly a month apart. Counted on the
 * calendar, so Nov 30 and Jan 2 (3 days late) match, and Jan 31 and Feb 28 are 0 apart.
 */
export function dayDistance(a: DateKey, b: DateKey): number {
  const [earlier, later] = a <= b ? [a, b] : [b, a];
  const aMonthLater = addMonths(parseDateKey(earlier), 1);
  return Math.abs(differenceInCalendarDays(parseDateKey(later), aMonthLater));
}

/** Whether two expenses look like the same bill paid in two months. */
export function sameBill(a: Entry, b: Entry): boolean {
  if (!a.categoryId || a.categoryId !== b.categoryId) return false;
  if (dayDistance(a.date, b.date) > BILL_DAY_SLACK) return false;
  if (a.amountCents === b.amountCents) return true;
  const noteA = normal(a.note);
  if (!noteA || noteA !== normal(b.note)) return false;
  const bigger = Math.max(a.amountCents, b.amountCents);
  return Math.abs(a.amountCents - b.amountCents) <= bigger * BILL_AMOUNT_SLACK;
}

/**
 * A bill in Bills that this spending already is: an expense bill in the same category with the
 * same name as the note, or an amount within 15%. Used by the Home card and by Quick add (no
 * "Repeat every month" then, so nobody ends up with two Rent bills).
 */
export function matchingBill(
  recurring: RecurringItem[],
  spending: { categoryId?: string; note?: string; amountCents: Cents },
): RecurringItem | undefined {
  const note = normal(spending.note);
  return recurring.find(
    (item) =>
      item.template.type === 'expense' &&
      item.template.categoryId === spending.categoryId &&
      ((note !== '' && normal(item.name) === note) ||
        (spending.amountCents > 0 &&
          Math.abs(item.template.amountCents - spending.amountCents) <=
            item.template.amountCents * BILL_AMOUNT_SLACK)),
  );
}

export function suggestionKey(entry: Entry): string {
  return `${entry.categoryId ?? ''}|${normal(entry.note) || entry.amountCents}`;
}

/**
 * Spending paid in two months in a row (this month and last, or last month and the one before)
 * that isn't a bill yet and wasn't put off with "Not now" lately. Newest first.
 * `entries` should hold this month and the two before it; `categoryNames` names a bill whose
 * entries have no note.
 */
export function billSuggestions(
  entries: Entry[],
  recurring: RecurringItem[],
  today: DateKey,
  snoozed: Record<string, DateKey>,
  categoryNames: Record<string, string>,
): BillSuggestion[] {
  const thisMonth = today.slice(0, 7) as MonthKey;
  const recent = [thisMonth, addMonthsToKey(thisMonth, -1)];
  // Only plain spending: entries logged with "Paid" or that pay a bill are already bills.
  const expenses = entries.filter(
    (e) => e.type === 'expense' && e.categoryId && !e.recurringId && e.date <= today,
  );
  const found = new Map<string, BillSuggestion>();
  const latestFirst = [...expenses].sort((a, b) => b.date.localeCompare(a.date));
  for (const latest of latestFirst) {
    if (!recent.includes(latest.month)) continue;
    const key = suggestionKey(latest);
    if (found.has(key)) continue;
    const snoozedOn = snoozed[key];
    if (
      snoozedOn &&
      differenceInCalendarDays(parseDateKey(today), parseDateKey(snoozedOn)) < BILL_HINT_SNOOZE_DAYS
    ) {
      continue;
    }
    // About a month before: usually last month, or the one before when the payment moved
    // over the end of a month (Dec 31, then Feb 1). `sameBill` checks it's a month apart.
    const before = [addMonthsToKey(latest.month, -1), addMonthsToKey(latest.month, -2)];
    const earlier = latestFirst.find(
      (e) => before.includes(e.month) && e.date < latest.date && sameBill(e, latest),
    );
    if (!earlier || matchingBill(recurring, latest)) continue;
    const dueDay = parseDateKey(latest.date).getDate();
    const after = latest.date > today ? latest.date : today;
    found.set(key, {
      key,
      name: latest.note?.trim()
        ? billName(latest.note)
        : (categoryNames[latest.categoryId ?? ''] ?? t('add.bill')),
      categoryId: latest.categoryId ?? '',
      amountCents: latest.amountCents,
      dueDay,
      dates: [earlier.date, latest.date],
      nextDate: nextMonthlyDate(toDateKey(addDays(parseDateKey(after), 1)), dueDay),
    });
  }
  return [...found.values()];
}
