import { useEffect, useMemo, useState } from 'react';

import { useToday } from '@/lib/hooks/useToday';
import { AppState } from 'react-native';

import {
  reportWriteError,
  useRecurring,
  useCheckinsSettled,
  useMonths,
  useReminderSettings,
  useStreak,
} from '@/lib/firebase';
import { syncReminders, type CheckinReminderInput } from '@/lib/notifications';
import { loggedToday } from '@/lib/streak';
import type { DateKey, RecurringItem } from '@/types';

import { reminderInputs } from './logic';
import { useLanguage } from '@/lib/i18n';

/**
 * Renders nothing. Mounted by the tabs for everyone, read only included (it used to live in the
 * payday popup, which hides without a plan, and then the phone's reminders stopped updating).
 */
export function ReminderSync({ hid, uid }: { hid: string; uid: string }): null {
  const today = useToday();
  useReminderSync(uid, hid, useRecurring(hid), today);
  return null;
}

/**
 * Keep scheduled reminders (paydays, bills, daily, check-in) up to date while the app is open:
 * after a payday is logged, a bill is added, today is logged, or a new day starts.
 */
export function useReminderSync(
  uid: string,
  hid: string,
  items: RecurringItem[] | undefined,
  today: DateKey,
): void {
  const settings = useReminderSettings(uid);
  // Once they log today, today's daily reminder is dropped.
  const logged = loggedToday(useStreak(uid), today);
  const language = useLanguage();
  const checkin = useCheckinReminderState(hid);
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
    if (!items || !settings || !checkin) return;
    const { bills, paydays } = reminderInputs(items);
    syncReminders(settings, bills, paydays, reportWriteError('syncReminders'), logged, checkin);
  }, [items, settings, today, logged, language, wakes, checkin]);
}

/**
 * What the check-in reminders need: the months settled (checked in, or plan kept) and the
 * months with entries. Once a month is settled, its reminders stop on every phone of the
 * household at the next sync.
 */
export function useCheckinReminderState(hid: string): CheckinReminderInput | undefined {
  const settled = useCheckinsSettled(hid);
  const months = useMonths(hid);
  return useMemo(() => {
    if (!settled || !months) return undefined;
    const used = Object.keys(months)
      .filter((month) => months[month].entryCount > 0)
      .sort();
    return { done: settled, used };
  }, [settled, months]);
}
