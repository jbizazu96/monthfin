import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { addDays } from 'date-fns';

import { paydaysBetween, parseDateKey, toDateKey } from '@/lib/money';
import type { DateKey, Frequency, ReminderSettings } from '@/types';

// Local notifications only: scheduled on this phone, nothing is sent to a server.
// Privacy: reminder text never includes amounts or balances, because it shows on the lock screen.

const CHANNEL_ID = 'reminders';

export const DEFAULT_REMINDERS: ReminderSettings = {
  daily: true,
  dailyHour: 20,
  dailyMinute: 0,
  bills: true,
  checkin: true,
  paydays: true,
};

/** Call once at startup: how notifications show while the app is open, and the Android channel. */
export function configureNotifications(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === 'android') {
    Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Reminders',
      // eslint-disable-next-line import/namespace -- exported via `export *`; the lint plugin misses it
      importance: Notifications.AndroidImportance.DEFAULT,
    }).catch(() => undefined);
  }
}

/** Ask for permission (shows the system prompt the first time). Returns true when allowed. */
export async function requestNotificationPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const next = await Notifications.requestPermissionsAsync();
  return next.granted;
}

export interface BillReminder {
  name: string;
  /** Day of the month the bill is due, 1-31. */
  dueDay: number;
}

/**
 * Day of the month to remind for a bill "2 days before". Monthly triggers need a fixed day,
 * so bills due on the 1st or 2nd (or late in the month) remind on the 28th, a day every month has.
 */
export function billReminderDay(dueDay: number): number {
  const day = dueDay - 2;
  return day >= 1 ? Math.min(day, 28) : 28;
}

export interface PaydayReminder {
  /** The next payday the app will ask about. */
  nextDate: DateKey;
  frequency: Frequency;
  dueDay?: number;
}

/** How far ahead payday reminders are scheduled. They are refreshed each time the app opens. */
const PAYDAY_HORIZON_DAYS = 60;
/** iOS keeps at most 64 scheduled notifications per app; leave room for the others. */
const MAX_PAYDAY_REMINDERS = 40;
const PAYDAY_HOUR = 9;

/**
 * Times for "Did your paycheck come in?" reminders: each predicted payday at 9 AM, from now
 * until the horizon, earliest first. Paydays that are already past are left out (the in-app
 * popup asks about those). Two paychecks on the same day share one reminder.
 */
export function paydayReminderTimes(paydays: PaydayReminder[], now: Date): Date[] {
  const today = toDateKey(now);
  const until = toDateKey(addDays(now, PAYDAY_HORIZON_DAYS));
  const days = new Set<DateKey>();
  for (const payday of paydays) {
    for (const day of paydaysBetween(payday.nextDate, payday.frequency, until, payday.dueDay)) {
      if (day >= today) days.add(day);
    }
  }
  return [...days]
    .sort()
    .map((day) => {
      const time = parseDateKey(day);
      time.setHours(PAYDAY_HOUR, 0, 0, 0);
      return time;
    })
    .filter((time) => time > now)
    .slice(0, MAX_PAYDAY_REMINDERS);
}

/** Replace all scheduled reminders with the ones these settings ask for. */
export async function scheduleReminders(
  settings: ReminderSettings,
  bills: BillReminder[],
  paydays: PaydayReminder[] = [],
): Promise<void> {
  const allowed = (await Notifications.getPermissionsAsync()).granted;
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!allowed) return;

  const jobs: Promise<string>[] = [];
  if (settings.daily) {
    jobs.push(
      Notifications.scheduleNotificationAsync({
        content: { title: 'MonthFin', body: 'Anything spent today? It takes 5 seconds to log.' },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: settings.dailyHour,
          minute: settings.dailyMinute,
          channelId: CHANNEL_ID,
        },
      }),
    );
  }
  if (settings.checkin) {
    jobs.push(
      Notifications.scheduleNotificationAsync({
        content: {
          title: 'Monthly check-in',
          body: 'Your month is almost done. Take a look and plan the next one.',
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.MONTHLY,
          day: 28,
          hour: 19,
          minute: 0,
          channelId: CHANNEL_ID,
        },
      }),
    );
  }
  if (settings.bills) {
    for (const bill of bills) {
      jobs.push(
        Notifications.scheduleNotificationAsync({
          content: { title: 'Bill due soon', body: `${bill.name} is due in 2 days.` },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.MONTHLY,
            day: billReminderDay(bill.dueDay),
            hour: 9,
            minute: 0,
            channelId: CHANNEL_ID,
          },
        }),
      );
    }
  }
  if (settings.paydays) {
    for (const date of paydayReminderTimes(paydays, new Date())) {
      jobs.push(
        Notifications.scheduleNotificationAsync({
          content: {
            title: 'Payday',
            body: 'Did your paycheck come in? Tap to log the real amount.',
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date,
            channelId: CHANNEL_ID,
          },
        }),
      );
    }
  }
  await Promise.all(jobs);
}

let lastSync = '';
let syncQueue: Promise<void> = Promise.resolve();

/**
 * Bring the phone's scheduled reminders in line with the latest settings and recurring items.
 * Runs one at a time (each run cancels and reschedules everything) and skips repeats.
 * The date is part of the key, so paydays that have passed drop off the next day.
 */
export function syncReminders(
  settings: ReminderSettings,
  bills: BillReminder[],
  paydays: PaydayReminder[],
  onError: (error: unknown) => void,
): void {
  const key = JSON.stringify([toDateKey(new Date()), settings, bills, paydays]);
  if (key === lastSync) return;
  lastSync = key;
  syncQueue = syncQueue.then(() => scheduleReminders(settings, bills, paydays)).catch(onError);
}
