import {
  addDays,
  addMonths,
  addYears,
  differenceInCalendarDays,
  endOfMonth,
  getDaysInMonth,
  setDate,
  startOfMonth,
} from 'date-fns';

import type { Cents, DateKey, Frequency, MonthKey } from '@/types';

import { monthOfDateKey, parseDateKey, parseMonthKey, toDateKey } from './dates';

/**
 * Real paydays in a month for a repeating paycheck, given one known payday (`anchor`).
 * Biweekly pay lands on actual dates, so some months have 3 paychecks: never assume 2.
 */
export function paydaysInMonth(anchor: DateKey, frequency: Frequency, month: MonthKey): DateKey[] {
  const anchorDate = parseDateKey(anchor);
  const first = startOfMonth(parseMonthKey(month));
  const last = endOfMonth(first);

  if (frequency === 'weekly' || frequency === 'biweekly') {
    const step = frequency === 'weekly' ? 7 : 14;
    const offset = differenceInCalendarDays(first, anchorDate);
    const stepsToFirst = Math.ceil(offset / step);
    const days: DateKey[] = [];
    for (
      let day = addDays(anchorDate, stepsToFirst * step);
      day <= last;
      day = addDays(day, step)
    ) {
      days.push(toDateKey(day));
    }
    return days;
  }

  if (frequency === 'monthly') {
    // A paycheck on the 31st falls on the last day of shorter months.
    const day = Math.min(anchorDate.getDate(), getDaysInMonth(first));
    return [toDateKey(setDate(first, day))];
  }

  // yearly: only in the anchor's month, every year
  if (anchorDate.getMonth() !== first.getMonth()) return [];
  const years = first.getFullYear() - anchorDate.getFullYear();
  const date = addYears(anchorDate, years);
  return [toDateKey(date)];
}

/** Paydays inside the month that are on or after the anchor (nothing is paid before it starts). */
export function expectedPaydays(anchor: DateKey, frequency: Frequency, month: MonthKey): DateKey[] {
  return paydaysInMonth(anchor, frequency, month).filter((day) => day >= anchor);
}

/** Expected income in a specific month, using real paydays. */
export function expectedIncomeInMonth(
  items: { amountCents: Cents; frequency: Frequency; nextDate: DateKey }[],
  month: MonthKey,
): Cents {
  return items.reduce(
    (sum, item) =>
      sum + item.amountCents * expectedPaydays(item.nextDate, item.frequency, month).length,
    0,
  );
}

const PER_YEAR: Record<Frequency, number> = { weekly: 52, biweekly: 26, monthly: 12, yearly: 1 };

/** A typical month on average ("About per month"), e.g. biweekly x 26 / 12. Rounded to the cent. */
export function averageMonthly(amountCents: Cents, frequency: Frequency): Cents {
  return Math.round((amountCents * PER_YEAR[frequency]) / 12);
}

/**
 * The payday after `date`. Weekly and biweekly add real days. Monthly keeps the same day of
 * the month (`dueDay`, default: the day of `date`), so a paycheck on the 31st lands on the
 * last day of shorter months and goes back to the 31st after them.
 */
export function nextPayday(date: DateKey, frequency: Frequency, dueDay?: number): DateKey {
  const current = parseDateKey(date);
  switch (frequency) {
    case 'weekly':
      return toDateKey(addDays(current, 7));
    case 'biweekly':
      return toDateKey(addDays(current, 14));
    case 'monthly': {
      const next = addMonths(startOfMonth(current), 1);
      const day = Math.min(dueDay ?? current.getDate(), getDaysInMonth(next));
      return toDateKey(setDate(next, day));
    }
    case 'yearly':
      return toDateKey(addYears(current, 1));
  }
}

/**
 * The first payday the app asks about, given the last paycheck someone told us about.
 * A paycheck from this month is asked about first (so the month starts with the real amount);
 * one from an earlier month is already in the past, so we wait for the next one.
 */
export function firstPaydayToAsk(
  lastPaid: DateKey,
  frequency: Frequency,
  today: DateKey,
): DateKey {
  if (monthOfDateKey(lastPaid) === monthOfDateKey(today)) return lastPaid;
  let day = nextPayday(lastPaid, frequency);
  while (day < today && monthOfDateKey(day) !== monthOfDateKey(today)) {
    day = nextPayday(day, frequency, parseDateKey(lastPaid).getDate());
  }
  return day;
}

/** Paydays from `from` (included) up to `until` (included), for reminders. */
export function paydaysBetween(
  from: DateKey,
  frequency: Frequency,
  until: DateKey,
  dueDay?: number,
): DateKey[] {
  const days: DateKey[] = [];
  for (let day = from; day <= until; day = nextPayday(day, frequency, dueDay)) days.push(day);
  return days;
}
