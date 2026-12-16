import { toDateKey } from '@/lib/money';

import { paydayReminderTimes } from '../index';

const keys = (dates: Date[]) => dates.map((d) => `${toDateKey(d)} ${d.getHours()}:00`);

describe('paydayReminderTimes', () => {
  it('reminds at 9 AM on each predicted payday in the next 60 days', () => {
    const now = new Date(2026, 11, 16, 12, 0); // Dec 16, noon
    const times = paydayReminderTimes([{ nextDate: '2026-12-25', frequency: 'biweekly' }], now);
    expect(keys(times)).toEqual([
      '2026-12-25 9:00',
      '2027-01-08 9:00',
      '2027-01-22 9:00',
      '2027-02-05 9:00',
    ]);
  });

  it('skips past paydays and today once 9 AM has passed', () => {
    const now = new Date(2026, 11, 16, 12, 0);
    const times = paydayReminderTimes([{ nextDate: '2026-12-02', frequency: 'weekly' }], now);
    expect(keys(times)[0]).toBe('2026-12-23 9:00');
  });

  it('keeps today when it is still before 9 AM', () => {
    const now = new Date(2026, 11, 16, 7, 0);
    const times = paydayReminderTimes(
      [{ nextDate: '2026-12-16', frequency: 'monthly', dueDay: 16 }],
      now,
    );
    // Feb 16 is past the 60-day horizon (Feb 14).
    expect(keys(times)).toEqual(['2026-12-16 9:00', '2027-01-16 9:00']);
  });

  it('shares one reminder when two paychecks fall on the same day', () => {
    const now = new Date(2026, 11, 16, 12, 0);
    const times = paydayReminderTimes(
      [
        { nextDate: '2026-12-18', frequency: 'biweekly' },
        { nextDate: '2026-12-18', frequency: 'weekly' },
      ],
      now,
    );
    expect(keys(times).filter((k) => k.startsWith('2026-12-18'))).toHaveLength(1);
  });
});
