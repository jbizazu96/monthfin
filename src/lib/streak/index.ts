import { addDays, differenceInCalendarDays } from 'date-fns';

import { parseDateKey, toDateKey } from '@/lib/money';
import type { DateKey } from '@/types';

/**
 * A person's logging streak (users/{uid}/private/streak): days in a row they logged
 * something, or tapped "Nothing spent today". It counts the day they logged, not the
 * entry's date. One missed day a week is forgiven (the "free day").
 */
export interface Streak {
  current: number;
  best: number;
  lastLoggedOn: DateKey | null;
  /** The last missed day that was forgiven. */
  freeDayOn: DateKey | null;
}

export const EMPTY_STREAK: Streak = { current: 0, best: 0, lastLoggedOn: null, freeDayOn: null };

/** Streak lengths that get a badge and a small celebration. */
export const STREAK_MILESTONES = [7, 30, 100];

const daysFrom = (from: DateKey, to: DateKey) =>
  differenceInCalendarDays(parseDateKey(to), parseDateKey(from));

const dayAfter = (day: DateKey) => toDateKey(addDays(parseDateKey(day), 1));

/** A missed day can be forgiven when no other day was forgiven in the 7 days before it. */
function canForgive(streak: Streak, missed: DateKey): boolean {
  return !streak.freeDayOn || daysFrom(streak.freeDayOn, missed) >= 7;
}

/** The streak after logging on `today`. Logging twice in a day changes nothing. */
export function logDay(streak: Streak, today: DateKey): Streak {
  const last = streak.lastLoggedOn;
  if (last && last >= today) return streak;
  let current = 1;
  let freeDayOn = streak.freeDayOn;
  if (last) {
    const gap = daysFrom(last, today);
    if (gap === 1) {
      current = streak.current + 1;
    } else if (gap === 2 && canForgive(streak, dayAfter(last))) {
      current = streak.current + 1;
      freeDayOn = dayAfter(last);
    }
  }
  return { current, best: Math.max(streak.best, current), lastLoggedOn: today, freeDayOn };
}

/**
 * The streak to show today: still alive if they logged today or yesterday, or the day
 * before yesterday when that missed day can still be forgiven. Otherwise 0.
 */
export function liveStreak(streak: Streak, today: DateKey): number {
  const last = streak.lastLoggedOn;
  if (!last) return 0;
  const gap = daysFrom(last, today);
  if (gap <= 1) return streak.current;
  if (gap === 2 && canForgive(streak, dayAfter(last))) return streak.current;
  return 0;
}

/** Whether they already logged (or said "nothing spent") today. */
export function loggedToday(streak: Streak | null | undefined, today: DateKey): boolean {
  return streak?.lastLoggedOn === today;
}
