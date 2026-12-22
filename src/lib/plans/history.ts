import { addMonthsToKey } from '@/lib/money/dates';
import type { MonthKey } from '@/types';

/** MonthFin Free looks back this many months, this one included (Josue's rule). Pro: all. */
export const FREE_HISTORY_MONTHS = 12;

/**
 * Why a month can't be shown: before the person started with MonthFin (nothing was logged
 * then), or older than MonthFin Free's last 12 months. Null when it can be shown.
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

/** The oldest month MonthFin Free shows, or null when every month can be shown. */
export function oldestFreeMonth(current: MonthKey, pro: boolean): MonthKey | null {
  return pro ? null : addMonthsToKey(current, -(FREE_HISTORY_MONTHS - 1));
}

/** The oldest month that can be shown: the later of the start and Free's limit. */
export function firstOpenMonth({ current, start, pro }: HistoryLimits): MonthKey {
  const oldest = oldestFreeMonth(current, pro);
  return oldest && oldest > start ? oldest : start;
}

/** Whether `month` can be shown, and if not, why. */
export function historyGate(month: MonthKey, limits: HistoryLimits): HistoryGate {
  if (month < limits.start) return 'before-start';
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
