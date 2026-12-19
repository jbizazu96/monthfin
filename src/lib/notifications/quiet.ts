import type { ReminderSettings } from '@/types';
import { currentLanguage, t } from '@/lib/i18n';

export type QuietHours = Pick<ReminderSettings, 'quiet' | 'quietStartHour' | 'quietEndHour'>;

/** Whether an hour (0-23) falls in quiet hours. "10 PM to 7 AM" wraps past midnight. */
export function inQuietHours(hour: number, quiet: QuietHours): boolean {
  const { quietStartHour: start, quietEndHour: end } = quiet;
  if (!quiet.quiet || start === end) return false;
  return start < end ? hour >= start && hour < end : hour >= start || hour < end;
}

/**
 * A reminder time that falls in quiet hours moves to when they end: 11 PM waits until 7 AM
 * the next morning, 5 AM until 7 AM the same morning. Other times stay as they are.
 */
export function outOfQuietHours(date: Date, quiet: QuietHours): Date {
  if (!inQuietHours(date.getHours(), quiet)) return date;
  const moved = new Date(date);
  if (date.getHours() >= quiet.quietEndHour) moved.setDate(moved.getDate() + 1);
  moved.setHours(quiet.quietEndHour, 0, 0, 0);
  return moved;
}

/** "10 PM to 7 AM" */
export function quietLabel(quiet: QuietHours): string {
  return t('remindersScreen.range', {
    start: hourLabel(quiet.quietStartHour),
    end: hourLabel(quiet.quietEndHour),
  });
}

/** 22 -> "10 PM", 0 -> "12 AM", 12 -> "12 PM" */
export function hourLabel(hour: number): string {
  // France uses the 24-hour clock: "22 h".
  if (currentLanguage() === 'fr') return t('remindersScreen.hour', { hour });
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h} ${hour < 12 ? 'AM' : 'PM'}`;
}
