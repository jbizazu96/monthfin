import * as Notifications from 'expo-notifications';

import { notifySoon, scheduleReminders } from '../index';
import type { ReminderSettings } from '@/types';

jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(async () => ({ granted: true })),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => undefined),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => undefined),
  SchedulableTriggerInputTypes: { DATE: 'date', TIME_INTERVAL: 'timeInterval' },
  AndroidImportance: { DEFAULT: 3 },
}));

const mocked = jest.mocked(Notifications);

const settings = {
  daily: false,
  dailyHour: 20,
  dailyMinute: 0,
  bills: false,
  billDaysBefore: 2,
  checkin: false,
  paydays: false,
  paydayEmail: false,
  checkinEmail: false,
  winsEmail: false,
  budgetAlerts: true,
  partner: false,
  partnerMinCents: 10000,
  quiet: false,
  quietStartHour: 22,
  quietEndHour: 7,
} as ReminderSettings;

describe('over-budget heads-up', () => {
  beforeEach(() => jest.clearAllMocks());

  it('is marked, so it can be told apart from the reminders', async () => {
    await notifySoon({ title: 'Food is at 85%', body: '…', url: '/category/food' }, settings);
    const request = mocked.scheduleNotificationAsync.mock.calls[0][0];
    expect(request.content.data).toEqual({ url: '/category/food', kind: 'heads-up' });
  });

  it('survives rescheduling the reminders (logging an expense does both at once)', async () => {
    mocked.getAllScheduledNotificationsAsync.mockResolvedValueOnce([
      { identifier: 'alert', content: { data: { kind: 'heads-up' } } },
      { identifier: 'daily', content: { data: { url: '/add' } } },
      { identifier: 'payday', content: { data: null } },
    ] as unknown as Notifications.NotificationRequest[]);
    await scheduleReminders(settings, []);
    expect(mocked.cancelAllScheduledNotificationsAsync).not.toHaveBeenCalled();
    const cancelled = mocked.cancelScheduledNotificationAsync.mock.calls.map((c) => c[0]);
    expect(cancelled).toEqual(['daily', 'payday']);
  });
});
