import { formatMonth } from '@/lib/money';
import type { MonthKey } from '@/types';

/** One month button in the month picker. */
export interface MonthOption {
  key: MonthKey;
  /** "Jan" … "Dec". */
  short: string;
  /** "January 2027", for screen readers. */
  long: string;
  disabled: boolean;
}

export const yearOf = (key: MonthKey): number => Number(key.slice(0, 4));

/** The 12 months of `year`; those outside min..max (inclusive) can't be picked. */
export function monthOptions(year: number, min?: MonthKey, max?: MonthKey): MonthOption[] {
  return Array.from({ length: 12 }, (_, index) => {
    const key = `${year}-${String(index + 1).padStart(2, '0')}`;
    return {
      key,
      // "Jan" or "Janv." in the app's language.
      short: formatMonth(key, 'MMM'),
      long: formatMonth(key),
      disabled: (min !== undefined && key < min) || (max !== undefined && key > max),
    };
  });
}

/** "January 2027" for a month key. */
export function monthLabel(key: MonthKey): string {
  return formatMonth(key);
}
