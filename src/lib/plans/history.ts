import { addMonthsToKey } from '@/lib/money/dates';
import type { MonthKey } from '@/types';

/** MonthFin Essential looks back this many months, this one included (Josue's rule). Pro: all. */
export const FREE_HISTORY_MONTHS = 12;

/**
 * Why a month can't be shown: before the person started with MonthFin (nothing was logged
 * then), or older than MonthFin Essential's last 12 months. Null when it can be shown.
 */
export type HistoryGate = 'before-start' | 'pro' | null;

export interface HistoryLimits {
  /** This month. */
  current: MonthKey;
  /** The first month with MonthFin: the household's start, or an earlier entry's month. */
  start: MonthKey;
  /** MonthFin Pro (or Pro features still open before subscriptions are live). */
  pro: boolean;
}

/** The oldest month MonthFin Essential shows, or null when every month can be shown. */
export function oldestFreeMonth(current: MonthKey, pro: boolean): MonthKey | null {
  return pro ? null : addMonthsToKey(current, -(FREE_HISTORY_MONTHS - 1));
}

/**
 * January of the year the person started (Josue's rule): someone who starts in February can go
 * back to January and add what they remember, but not to an earlier year.
 */
export function openFromMonth(start: MonthKey): MonthKey {
  return `${start.slice(0, 4)}-01`;
}

/**
 * The oldest month that can be shown: the later of January of the start year and Free's limit.
 */
export function firstOpenMonth({ current, start, pro }: HistoryLimits): MonthKey {
  const oldest = oldestFreeMonth(current, pro);
  const from = openFromMonth(start);
  return oldest && oldest > from ? oldest : from;
}

/**
 * The oldest month with data to chart (Trends): the later of the real start and Free's limit,
 * so the empty months before the start don't show as months of $0.
 */
export function firstDataMonth({ current, start, pro }: HistoryLimits): MonthKey {
  const oldest = oldestFreeMonth(current, pro);
  return oldest && oldest > start ? oldest : start;
}

/** Whether `month` can be shown, and if not, why. */
export function historyGate(month: MonthKey, limits: HistoryLimits): HistoryGate {
  if (month < openFromMonth(limits.start)) return 'before-start';
  const oldest = oldestFreeMonth(limits.current, limits.pro);
  return oldest && month < oldest ? 'pro' : null;
}

/**
 * The back arrow goes one month past the first open one (so the page explaining why shows),
 * and no further.
 */
export function canGoBack(month: MonthKey, limits: HistoryLimits): boolean {
  return month >= firstOpenMonth(limits);
}

/** The first month with MonthFin: the household's start, or the oldest month with entries. */
export function startMonth(
  created: MonthKey | null,
  monthsWithEntries: MonthKey[],
): MonthKey | null {
  const all = [...monthsWithEntries, ...(created ? [created] : [])].sort();
  return all[0] ?? null;
}
