import { getDaysInMonth } from 'date-fns';

import { addMonthsToKey, parseDateKey } from '@/lib/money';
import type { DateKey, MonthKey } from '@/types';

/**
 * When the monthly check-in reminder comes (Josue's rules): 2 days before a month ends, then
 * each of the first 5 days of the next month, until someone in the household checks in for
 * that month or keeps its plan for the next one. Each is one reminder at 7 PM.
 */
export const CHECKIN_DAYS_BEFORE_END = 2;
export const CHECKIN_LATE_DAYS = 5;
/** At most this many are scheduled at once (their share of iOS's 64). */
export const MAX_CHECKIN_REMINDERS = 6;

export interface CheckinReminderInput {
  /** Months checked in for, or whose plan was kept for the next month ('YYYY-MM'). */
  done: MonthKey[];
  /** Months with entries. */
  used: MonthKey[];
}

export interface CheckinReminderDay {
  day: DateKey;
  /** The month the check-in looks back at. */
  month: MonthKey;
  /** After that month ended (the first days of the next one). */
  late: boolean;
}

/** The day, 2 days before a month's last day, that its check-in reminder comes. */
export function checkinReminderDay(month: MonthKey): DateKey {
  const last = getDaysInMonth(parseDateKey(`${month}-01`));
  return `${month}-${String(last - CHECKIN_DAYS_BEFORE_END).padStart(2, '0')}`;
}

function lateDay(month: MonthKey, day: number): DateKey {
  return `${addMonthsToKey(month, 1)}-${String(day).padStart(2, '0')}`;
}

/**
 * The check-in reminders to schedule from today (today included; the caller drops a time that
 * has passed). In the first 5 days of a month: the ones left for last month (only when it has
 * entries), and this month's day before the end. Otherwise: this month's day before the end
 * (unless past) and the first 5 days of next month. Never more than 6.
 */
export function checkinReminderDays(
  today: DateKey,
  input: CheckinReminderInput,
): CheckinReminderDay[] {
  const month = today.slice(0, 7);
  const day = Number(today.slice(8, 10));
  const before = addMonthsToKey(month, -1);
  const inLateDays = day <= CHECKIN_LATE_DAYS;
  const out: CheckinReminderDay[] = [];
  if (inLateDays && input.used.includes(before) && !input.done.includes(before)) {
    for (let d = day; d <= CHECKIN_LATE_DAYS; d++) {
      out.push({ day: lateDay(before, d), month: before, late: true });
    }
  }
  if (!input.done.includes(month)) {
    const end = checkinReminderDay(month);
    if (end >= today) out.push({ day: end, month, late: false });
    if (!inLateDays) {
      for (let d = 1; d <= CHECKIN_LATE_DAYS; d++) {
        out.push({ day: lateDay(month, d), month, late: true });
      }
    }
  }
  return out.slice(0, MAX_CHECKIN_REMINDERS);
}
