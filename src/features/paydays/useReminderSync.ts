import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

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
  // Each time MonthFin comes back to the front: if the last sync found notifications off, it
  // tries again, so turning them on in the phone's Settings is enough.
  const [wakes, setWakes] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setWakes((n) => n + 1);
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!items || !settings) return;
    const { bills, paydays } = reminderInputs(items);
    syncReminders(settings, bills, paydays, reportWriteError('syncReminders'), logged);
  }, [items, settings, today, logged, language, wakes]);
}
