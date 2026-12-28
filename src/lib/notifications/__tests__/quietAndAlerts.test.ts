import { setPickedLanguage } from '@/lib/i18n';

import { alertLevels, alertText, nextAlerts, spentPercent } from '../budgetAlerts';
import {
  dailyReminderTimes,
  DAILY_DAYS,
  MAX_CHECKIN_REMINDERS,
  IOS_MAX_SCHEDULED,
  MAX_BILL_REMINDERS,
  MAX_PAYDAY_REMINDERS,
} from '../index';
import { hourLabel, inQuietHours, outOfQuietHours, quietLabel } from '../quiet';

const night = { quiet: true, quietStartHour: 22, quietEndHour: 7 };

describe('quiet hours', () => {
  it('wraps past midnight', () => {
    expect(inQuietHours(22, night)).toBe(true);
    expect(inQuietHours(3, night)).toBe(true);
    expect(inQuietHours(7, night)).toBe(false);
    expect(inQuietHours(21, night)).toBe(false);
  });

  it('works for a window inside one day, and when off', () => {
    const nap = { quiet: true, quietStartHour: 13, quietEndHour: 15 };
    expect(inQuietHours(14, nap)).toBe(true);
    expect(inQuietHours(15, nap)).toBe(false);
    expect(inQuietHours(23, { ...night, quiet: false })).toBe(false);
    expect(inQuietHours(5, { quiet: true, quietStartHour: 7, quietEndHour: 7 })).toBe(false);
  });

  it('moves a time in quiet hours to when they end', () => {
    const late = outOfQuietHours(new Date(2026, 11, 17, 23, 30), night);
    expect(late).toEqual(new Date(2026, 11, 18, 7, 0));
    const early = outOfQuietHours(new Date(2026, 11, 31, 5, 0), night);
    expect(early).toEqual(new Date(2026, 11, 31, 7, 0));
    const fine = new Date(2026, 11, 17, 20, 0);
    expect(outOfQuietHours(fine, night)).toBe(fine);
  });

  it('labels hours', () => {
    expect(quietLabel(night)).toBe('10 PM to 7 AM');
    expect(hourLabel(0)).toBe('12 AM');
    expect(hourLabel(12)).toBe('12 PM');
  });

  it('labels hours the French way', () => {
    setPickedLanguage('fr');
    expect(quietLabel(night)).toBe('de 22 h à 7 h');
    setPickedLanguage(null);
  });
});

describe('over budget heads-up', () => {
  it('finds categories at 80% and over, ignoring unplanned ones', () => {
    expect(
      alertLevels(
        { food: 10000, car: 10000, fun: 10000, gas: 10000, zero: 0 },
        { food: 8000, car: 10500, fun: 7900, gas: 10000, zero: 500, other: 900 },
      ),
    ).toEqual({ food: 'near', car: 'over', gas: 'full' });
  });

  it('works out the share used, rounded down', () => {
    expect(spentPercent(10000, 9999)).toBe(99);
    expect(spentPercent(10000, 8550)).toBe(85);
    expect(spentPercent(0, 500)).toBe(0);
  });

  it('alerts again at exactly the plan, then over it', () => {
    const record = { month: '2026-12', levels: { food: 'near' as const } };
    const step = nextAlerts('2026-12', { food: 'full' }, record);
    expect(step.send).toEqual([{ categoryId: 'food', level: 'full' }]);
    expect(nextAlerts('2026-12', { food: 'over' }, step.record).send).toHaveLength(1);
  });

  it('starts quietly when there is no record yet', () => {
    expect(nextAlerts('2026-12', { food: 'over' }, null)).toEqual({
      send: [],
      record: { month: '2026-12', levels: { food: 'over' } },
    });
  });

  it('alerts each step once, and again after going back down', () => {
    let record = { month: '2026-12', levels: {} };
    let step = nextAlerts('2026-12', { food: 'near' }, record);
    expect(step.send).toEqual([{ categoryId: 'food', level: 'near' }]);
    record = step.record;
    expect(nextAlerts('2026-12', { food: 'near' }, record).send).toEqual([]);
    step = nextAlerts('2026-12', { food: 'over', car: 'over' }, record);
    expect(step.send).toEqual([
      { categoryId: 'food', level: 'over' },
      { categoryId: 'car', level: 'over' },
    ]);
    // An entry was edited down, then it crossed again.
    step = nextAlerts('2026-12', {}, step.record);
    expect(nextAlerts('2026-12', { food: 'near' }, step.record).send).toHaveLength(1);
  });

  it('starts fresh in a new month', () => {
    const old = { month: '2026-11', levels: { food: 'over' as const } };
    expect(nextAlerts('2026-12', { food: 'near' }, old).send).toEqual([
      { categoryId: 'food', level: 'near' },
    ]);
  });

  it('words alerts without amounts', () => {
    expect(alertText('Food', 'near', 'December', 92)).toEqual({
      title: 'Heads-up: Food',
      body: 'Food is at 92% of December’s plan.',
    });
    expect(alertText('Food', 'near', 'December', 100).body).toBe(
      'Food is at 99% of December’s plan.',
    );
    expect(alertText('Food', 'full', 'December', 100)).toEqual({
      title: 'Food used its whole plan',
      body: 'Food has used all of December’s plan. Anything more goes over.',
    });
    expect(alertText('Food', 'over', 'December', 120).body).not.toMatch(/\$/);
  });
});

describe('daily reminder times', () => {
  const settings = { dailyHour: 20, dailyMinute: 0, ...night };

  it('starts today, or tomorrow once today is logged', () => {
    const now = new Date(2026, 11, 17, 9, 0);
    const notLogged = dailyReminderTimes(settings, now, false);
    expect(notLogged).toHaveLength(DAILY_DAYS);
    expect(notLogged[0]).toEqual(new Date(2026, 11, 17, 20, 0));
    expect(dailyReminderTimes(settings, now, true)[0]).toEqual(new Date(2026, 11, 18, 20, 0));
  });

  it('all reminders together stay within the 64 an iPhone keeps', () => {
    expect(
      DAILY_DAYS + MAX_BILL_REMINDERS + MAX_PAYDAY_REMINDERS + MAX_CHECKIN_REMINDERS,
    ).toBeLessThanOrEqual(IOS_MAX_SCHEDULED);
  });

  it('skips a time already past and moves quiet ones', () => {
    const late = new Date(2026, 11, 17, 21, 0);
    expect(dailyReminderTimes(settings, late, false)[0]).toEqual(new Date(2026, 11, 18, 20, 0));
    const quietTime = { ...settings, dailyHour: 22 };
    expect(dailyReminderTimes(quietTime, new Date(2026, 11, 17, 9, 0), false)[0]).toEqual(
      new Date(2026, 11, 18, 7, 0),
    );
  });
});
