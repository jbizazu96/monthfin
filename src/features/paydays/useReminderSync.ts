import { useEffect } from 'react';

import { reportWriteError, useReminderSettings } from '@/lib/firebase';
import { syncReminders } from '@/lib/notifications';
import type { DateKey, RecurringItem } from '@/types';

import { reminderInputs } from './logic';

/**
 * Keep scheduled reminders (paydays, bills, daily, check-in) up to date while the app is open:
 * after a payday is logged, a bill is added, or a new day starts.
 */
export function useReminderSync(
  uid: string,
  items: RecurringItem[] | undefined,
  today: DateKey,
): void {
  const settings = useReminderSettings(uid);
  useEffect(() => {
    if (!items || !settings) return;
    const { bills, paydays } = reminderInputs(items);
    syncReminders(settings, bills, paydays, reportWriteError('syncReminders'));
  }, [items, settings, today]);
}
