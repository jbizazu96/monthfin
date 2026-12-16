import { addMonths, differenceInCalendarMonths, format, isValid, parseISO } from 'date-fns';

import type { DateKey, MonthKey } from '@/types';

// Dates are stored as plain strings in the household's local time, so a "Dec 31" entry
// never drifts to Jan 1 because of time zones. date-fns parseISO reads 'YYYY-MM-DD' as local.

export function toDateKey(date: Date): DateKey {
  return format(date, 'yyyy-MM-dd');
}

export function toMonthKey(date: Date): MonthKey {
  return format(date, 'yyyy-MM');
}

export function monthOfDateKey(dateKey: DateKey): MonthKey {
  return dateKey.slice(0, 7);
}

export function parseDateKey(dateKey: DateKey): Date {
  return parseISO(dateKey);
}

export function parseMonthKey(monthKey: MonthKey): Date {
  return parseISO(`${monthKey}-01`);
}

export function addMonthsToKey(monthKey: MonthKey, months: number): MonthKey {
  return toMonthKey(addMonths(parseMonthKey(monthKey), months));
}

/** Whole months from one month to another: Dec 2026 -> Dec 2027 is 12. */
export function monthsBetween(from: MonthKey, to: MonthKey): number {
  return differenceInCalendarMonths(parseMonthKey(to), parseMonthKey(from));
}

/** "December 2026" by default, or any date-fns pattern such as 'MMM yyyy'. */
export function formatMonth(monthKey: MonthKey, pattern = 'MMMM yyyy'): string {
  return format(parseMonthKey(monthKey), pattern);
}

export function isValidDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = parseISO(value);
  return isValid(date) && toDateKey(date) === value;
}

export function isValidMonthKey(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}
