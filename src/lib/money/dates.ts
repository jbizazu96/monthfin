import {
  addMonths,
  differenceInCalendarMonths,
  format,
  isValid,
  parseISO,
  type Locale,
} from 'date-fns';
import { fr } from 'date-fns/locale';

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

let dateLocale: Locale | undefined;

/** Set by src/lib/i18n when the app's language changes (French month and day names). */
export function setDateLanguage(language: 'en' | 'fr'): void {
  dateLocale = language === 'fr' ? fr : undefined;
}

/**
 * A date shown to people, in the app's language: formatDate(date, 'MMM d') is "Dec 19" or
 * "déc. 19" (French usually puts the day first: use 'd MMM' there). Not for stored keys.
 */
export function formatDate(date: Date, pattern: string): string {
  return format(date, pattern, { locale: dateLocale });
}

/**
 * "December 2026" by default, or any date-fns pattern such as 'MMM yyyy'. French month names
 * start with a capital here ("Décembre 2026"), since a month usually starts a title or line.
 */
export function formatMonth(monthKey: MonthKey, pattern = 'MMMM yyyy'): string {
  const text = formatDate(parseMonthKey(monthKey), pattern);
  return dateLocale ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

/** A month inside a sentence: "plan January" in English, "préparez janvier" in French. */
export function monthInText(monthKey: MonthKey, pattern = 'MMMM yyyy'): string {
  return formatDate(parseMonthKey(monthKey), pattern);
}

export function isValidDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = parseISO(value);
  return isValid(date) && toDateKey(date) === value;
}

export function isValidMonthKey(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}
