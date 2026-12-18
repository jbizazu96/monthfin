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

const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const yearOf = (key: MonthKey): number => Number(key.slice(0, 4));

/** The 12 months of `year`; those outside min..max (inclusive) can't be picked. */
export function monthOptions(year: number, min?: MonthKey, max?: MonthKey): MonthOption[] {
  return SHORT.map((short, index) => {
    const key = `${year}-${String(index + 1).padStart(2, '0')}`;
    return {
      key,
      short,
      long: `${LONG[index]} ${year}`,
      disabled: (min !== undefined && key < min) || (max !== undefined && key > max),
    };
  });
}

/** "January 2027" for a month key. */
export function monthLabel(key: MonthKey): string {
  return `${LONG[Number(key.slice(5, 7)) - 1]} ${yearOf(key)}`;
}
