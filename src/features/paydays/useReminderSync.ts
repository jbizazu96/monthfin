import { useEffect } from 'react';

import { reportWriteError, useReminderSettings, useStreak } from '@/lib/firebase';
import { syncReminders } from '@/lib/notifications';
import { loggedToday } from '@/lib/streak';
import type { DateKey, RecurringItem } from '@/types';

import { reminderInputs } from './logic';
import { useLanguage } from '@/lib/i18n';

/**
 * Keep scheduled reminders (paydays, bills, daily, check-in) up to date while the app is open:
 * after a payday is logged, a bill is added, today is logged, or a new day starts.
 */
export function useReminderSync(
  uid: string,
  items: RecurringItem[] | undefined,
  today: DateKey,
): void {
  const settings = useReminderSettings(uid);
  // Once they log today, today's daily reminder is dropped.
  const logged = loggedToday(useStreak(uid), today);
  const language = useLanguage();
  useEffect(() => {
    if (!items || !settings) return;
    const { bills, paydays } = reminderInputs(items);
    syncReminders(settings, bills, paydays, reportWriteError('syncReminders'), logged);
  }, [items, settings, today, logged, language]);
}
