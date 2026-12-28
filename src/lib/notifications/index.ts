import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { addDays } from 'date-fns';

import { paydaysBetween, parseDateKey, toDateKey } from '@/lib/money';
import type { DateKey, Frequency, ReminderSettings } from '@/types';

import { checkinReminderDays, type CheckinReminderInput } from './checkinDays';
import { outOfQuietHours, type QuietHours } from './quiet';
import { t } from '@/lib/i18n';

export {
  alertLevels,
  alertText,
  nextAlerts,
  spentPercent,
  type AlertLevel,
  type AlertRecord,
} from './budgetAlerts';
export {
  checkinReminderDay,
  checkinReminderDays,
  MAX_CHECKIN_REMINDERS,
  type CheckinReminderInput,
} from './checkinDays';
export { hourLabel, inQuietHours, outOfQuietHours, quietLabel, type QuietHours } from './quiet';

// Local notifications only: scheduled on this phone, nothing is sent to a server.
// Privacy: reminder text never includes amounts or balances, because it shows on the lock screen.

const CHANNEL_ID = 'reminders';

export const DEFAULT_REMINDERS: ReminderSettings = {
  daily: true,
  dailyHour: 20,
  dailyMinute: 0,
  bills: true,
  billDaysBefore: 2,
  checkin: true,
  paydays: true,
  paydayEmail: true,
  checkinEmail: true,
  winsEmail: true,
  budgetAlerts: true,
  partner: false,
  partnerMinCents: 10000,
  quiet: true,
  quietStartHour: 22,
  quietEndHour: 7,
  timeZone: '',
};

/** Where a tap on the check-in reminder goes. */
export const CHECKIN_URL = '/checkin/recap';

/** The app screen a notification opens, if it names one. */
export function notificationUrl(data: unknown): string | null {
  if (data && typeof data === 'object' && 'url' in data) {
    const url = (data as { url: unknown }).url;
    if (typeof url === 'string' && url.startsWith('/')) return url;
  }
  return null;
}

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
      // HIGH: shows at the top of the screen like other apps' reminders (DEFAULT only adds an
      // icon to the status bar, which looked like nothing came).
      // eslint-disable-next-line import/namespace -- exported via `export *`; the lint plugin misses it
      importance: Notifications.AndroidImportance.HIGH,
    }).catch(() => undefined);
  }
}

/** Ask for permission (shows the system prompt the first time). Returns true when allowed. */
/** Whether the phone lets MonthFin show notifications right now (never asks). */
export async function notificationsAllowed(): Promise<boolean> {
  return (await Notifications.getPermissionsAsync()).granted;
}

export async function requestNotificationPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const next = await Notifications.requestPermissionsAsync();
  return next.granted;
}

export interface BillReminder {
  name: string;
  /** The next due date (the item's nextDate). */
  nextDate: DateKey;
  frequency: Frequency;
  /** Monthly bills: the day of the month it is due, 1-31. */
  dueDay?: number;
}

/** How far ahead bill reminders are scheduled. They are refreshed each time the app opens. */
const BILL_HORIZON_DAYS = 45;
/**
 * iOS keeps at most 64 scheduled notifications per app (more are dropped without a word).
 * Daily 28 + bills 20 + paydays 10 + the monthly check-in 6 = 64. Each list keeps the soonest.
 */
export const IOS_MAX_SCHEDULED = 64;
export const MAX_BILL_REMINDERS = 20;
/** The choices for how early the bill reminder comes; 2 is the default. */
export const BILL_DAYS_CHOICES = [2, 3, 5];
const BILL_HOUR = 9;

/**
 * "Bill due soon" reminders: 9 AM, `daysBefore` days before each due date in the next 45 days,
 * for any frequency, earliest first. Times already past are left out (late bills show in the app).
 */
export function billReminderTimes(
  bills: BillReminder[],
  now: Date,
  daysBefore = 2,
): { name: string; date: Date }[] {
  const until = toDateKey(addDays(now, BILL_HORIZON_DAYS));
  const out: { name: string; date: Date }[] = [];
  for (const bill of bills) {
    for (const day of paydaysBetween(bill.nextDate, bill.frequency, until, bill.dueDay)) {
      const date = addDays(parseDateKey(day), -daysBefore);
      date.setHours(BILL_HOUR, 0, 0, 0);
      if (date > now) out.push({ name: bill.name, date });
    }
  }
  return out
    .sort((a, b) => a.date.getTime() - b.date.getTime() || a.name.localeCompare(b.name))
    .slice(0, MAX_BILL_REMINDERS);
}

export interface PaydayReminder {
  /** The next payday the app will ask about. */
  nextDate: DateKey;
  frequency: Frequency;
  dueDay?: number;
}

/** How far ahead payday reminders are scheduled. They are refreshed each time the app opens. */
const PAYDAY_HORIZON_DAYS = 60;
/** Paydays' share of iOS's 64 (see MAX_BILL_REMINDERS). */
export const MAX_PAYDAY_REMINDERS = 10;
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

/**
 * Daily reminders are scheduled this many days ahead (refreshed whenever the app opens), so
 * someone who stops opening the app still gets about a month of nudges (Josue's choice: 30,
 * now 28 to leave room for the check-in's 6 within iOS's 64).
 */
export const DAILY_DAYS = 28;

/**
 * The daily "anything spent today?" times: one a day at the chosen time for the next 28 days,
 * skipping today when they already logged (or the time has passed), and moved out of quiet
 * hours. Dated one by one (not a repeating trigger) so a logged day can be skipped.
 */
export function dailyReminderTimes(
  settings: Pick<ReminderSettings, 'dailyHour' | 'dailyMinute'> & QuietHours,
  now: Date,
  loggedToday: boolean,
): Date[] {
  const out: Date[] = [];
  for (let day = loggedToday ? 1 : 0; out.length < DAILY_DAYS; day++) {
    const time = addDays(now, day);
    time.setHours(settings.dailyHour, settings.dailyMinute, 0, 0);
    const moved = outOfQuietHours(time, settings);
    if (moved > now) out.push(moved);
  }
  return out;
}

/** What each reminder says, and the page a tap opens. Never amounts. */
export const reminderContent = {
  daily: () => ({
    title: 'MonthFin',
    body: t('notify.daily'),
    data: { url: '/add' },
  }),
  checkin: () => ({
    title: t('notify.checkin'),
    body: t('notify.checkinBody'),
    data: { url: CHECKIN_URL },
  }),
  // The first 5 days of a month, while last month's check-in waits.
  checkinLate: () => ({
    title: t('notify.checkinLate'),
    body: t('notify.checkinLateBody'),
    data: { url: CHECKIN_URL },
  }),
  bill: (name: string, daysBefore: number) => ({
    title: t('notify.bill'),
    body: t('notify.billBody', { name, count: daysBefore }),
    data: { url: '/bills' },
  }),
  // No link: the payday popup shows on any tab once the app opens.
  payday: () => ({
    title: t('notify.payday'),
    body: t('notify.paydayBody'),
  }),
};

// Taps open the page in `data.url` (see useNotificationLinks).

/** Start of every scheduled reminder's id (see scheduleReminders). */
const REMINDER_ID = 'monthfin-reminder-';

/** Marks over-budget heads-ups (in `data.kind`), so rescheduling the reminders leaves them alone. */
const HEADS_UP = 'heads-up';

/**
 * Cancel the scheduled reminders, but never a heads-up: logging an expense sends one and
 * reschedules the reminders at the same moment, and cancelling everything used to remove the
 * heads-up before it showed (or the one held back until quiet hours end).
 */
async function cancelRemindersOnly(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((request) => request.content.data?.kind !== HEADS_UP)
      .map((request) => Notifications.cancelScheduledNotificationAsync(request.identifier)),
  );
}

/** Reminders play the phone's usual notification sound (Josue's choice), so they aren't missed. */
function withSound<T extends object>(content: T): T & { sound: true } {
  return { ...content, sound: true };
}

/** Replace all scheduled reminders with the ones these settings ask for. */
export async function scheduleReminders(
  settings: ReminderSettings,
  bills: BillReminder[],
  paydays: PaydayReminder[] = [],
  loggedToday = false,
  checkinState: CheckinReminderInput = { done: [], used: [] },
): Promise<void> {
  const allowed = (await Notifications.getPermissionsAsync()).granted;
  await cancelRemindersOnly();
  if (!allowed) {
    // Nothing was scheduled: let the next sync try again (once the phone allows notifications).
    lastSync = '';
    return;
  }

  const jobs: Promise<string>[] = [];
  // A fixed id for each reminder (its kind and place in the list): scheduling one again
  // replaces it instead of adding a copy, so two syncs that overlap (a reload, Activate while
  // the background sync runs) can't leave every reminder twice on the phone.
  const counts: Record<string, number> = {};
  const id = (kind: string) => {
    counts[kind] = (counts[kind] ?? 0) + 1;
    return `${REMINDER_ID}${kind}-${counts[kind]}`;
  };
  const checkin = quietTime(19, 0, settings);
  if (settings.daily) {
    for (const date of dailyReminderTimes(settings, new Date(), loggedToday)) {
      jobs.push(
        Notifications.scheduleNotificationAsync({
          identifier: id('daily'),
          content: withSound(reminderContent.daily()),
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date,
            channelId: CHANNEL_ID,
          },
        }),
      );
    }
  }
  if (settings.checkin) {
    // 2 days before the month ends, then the first 5 days of the next, until it's done.
    const now = new Date();
    for (const due of checkinReminderDays(toDateKey(now), checkinState)) {
      const date = parseDateKey(due.day);
      date.setHours(checkin.hour, checkin.minute, 0, 0);
      if (date <= now) continue;
      jobs.push(
        Notifications.scheduleNotificationAsync({
          identifier: id('checkin'),
          content: withSound(due.late ? reminderContent.checkinLate() : reminderContent.checkin()),
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date,
            channelId: CHANNEL_ID,
          },
        }),
      );
    }
  }
  if (settings.bills) {
    const daysBefore = settings.billDaysBefore;
    for (const reminder of billReminderTimes(bills, new Date(), daysBefore)) {
      jobs.push(
        Notifications.scheduleNotificationAsync({
          identifier: id('bill'),
          content: withSound(reminderContent.bill(reminder.name, daysBefore)),
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: outOfQuietHours(reminder.date, settings),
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
          identifier: id('payday'),
          content: withSound(reminderContent.payday()),
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: outOfQuietHours(date, settings),
            channelId: CHANNEL_ID,
          },
        }),
      );
    }
  }
  await Promise.all(jobs);
}

/** A daily time of day, moved to the end of quiet hours when it falls inside them. */
export function quietTime(
  hour: number,
  minute: number,
  quiet: QuietHours,
): { hour: number; minute: number } {
  const moved = outOfQuietHours(new Date(2026, 0, 1, hour, minute), quiet);
  return { hour: moved.getHours(), minute: moved.getMinutes() };
}

/**
 * Show a notification now (or, during quiet hours, when they end). Used for alerts that
 * come from what happens in the app, like the over-budget heads-up.
 */
export async function notifySoon(
  content: { title: string; body: string; url?: string },
  quiet: QuietHours,
): Promise<void> {
  if (!(await Notifications.getPermissionsAsync()).granted) return;
  const now = new Date();
  const at = outOfQuietHours(now, quiet);
  await Notifications.scheduleNotificationAsync({
    content: {
      title: content.title,
      body: content.body,
      sound: true,
      data: content.url ? { url: content.url, kind: HEADS_UP } : { kind: HEADS_UP },
    },
    trigger:
      at === now
        ? { channelId: CHANNEL_ID }
        : {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: at,
            channelId: CHANNEL_ID,
          },
  });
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
  loggedToday = false,
  checkin?: CheckinReminderInput,
): void {
  const key = JSON.stringify([
    toDateKey(new Date()),
    settings,
    bills,
    paydays,
    loggedToday,
    checkin,
  ]);
  if (key === lastSync) return;
  lastSync = key;
  syncQueue = syncQueue
    .then(() => scheduleReminders(settings, bills, paydays, loggedToday, checkin))
    .catch((error: unknown) => {
      // Try again at the next sync instead of waiting for something to change.
      lastSync = '';
      onError(error);
    });
}

/**
 * Schedule everything again now, even when nothing changed since the last sync: after the phone
 * allows notifications (the last sync found none allowed and scheduled nothing), or from the
 * Reminders page's Activate button. Resolves once it's done.
 */
export function refreshReminders(
  settings: ReminderSettings,
  bills: BillReminder[],
  paydays: PaydayReminder[],
  loggedToday = false,
  checkin?: CheckinReminderInput,
): Promise<void> {
  lastSync = JSON.stringify([
    toDateKey(new Date()),
    settings,
    bills,
    paydays,
    loggedToday,
    checkin,
  ]);
  syncQueue = syncQueue.then(() =>
    scheduleReminders(settings, bills, paydays, loggedToday, checkin),
  );
  const done = syncQueue;
  syncQueue = syncQueue.catch(() => undefined);
  return done;
}

/**
 * Cancel every reminder scheduled on this phone (no household anymore, for example after being
 * removed from one), so another household's bills stop showing up. The next sync starts fresh.
 */
export function clearScheduledReminders(): void {
  lastSync = '';
  syncQueue = syncQueue
    .then(() => Notifications.cancelAllScheduledNotificationsAsync())
    .catch(() => undefined);
}

/** Dev builds only: what is scheduled on this phone, soonest first (to check the reminders). */
export async function scheduledReminders(): Promise<
  { title: string; body: string; at: Date | null }[]
> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  return scheduled
    .map((request) => {
      const trigger = request.trigger as { value?: number; date?: number | string } | null;
      const raw = trigger?.value ?? trigger?.date;
      return {
        title: request.content.title ?? '',
        body: request.content.body ?? '',
        at: raw === undefined ? null : new Date(raw),
      };
    })
    .sort((a, b) => (a.at?.getTime() ?? 0) - (b.at?.getTime() ?? 0));
}

/** Dev builds only: show one reminder in 5 seconds, to check how it looks and where a tap goes. */
export async function sendTestReminder(content: {
  title: string;
  body: string;
  data?: Record<string, string>;
}): Promise<boolean> {
  if (!(await requestNotificationPermission())) return false;
  await Notifications.scheduleNotificationAsync({
    content: withSound(content),
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 5,
      channelId: CHANNEL_ID,
    },
  });
  return true;
}
