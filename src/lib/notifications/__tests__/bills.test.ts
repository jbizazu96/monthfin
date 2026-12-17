import { toDateKey } from '@/lib/money';

import { billReminderTimes } from '../index';

const keys = (list: { name: string; date: Date }[]) =>
  list.map((r) => `${r.name} ${toDateKey(r.date)} ${r.date.getHours()}:00`);

describe('billReminderTimes', () => {
  const now = new Date(2026, 11, 16, 12, 0); // Dec 16, noon

  it('reminds at 9 AM two days before each due date in the next 45 days', () => {
    const times = billReminderTimes(
      [
        { name: 'Rent', nextDate: '2027-01-01', frequency: 'monthly', dueDay: 1 },
        { name: 'Sitter', nextDate: '2026-12-19', frequency: 'biweekly' },
      ],
      now,
    );
    expect(keys(times)).toEqual([
      'Sitter 2026-12-17 9:00',
      'Rent 2026-12-30 9:00',
      'Sitter 2026-12-31 9:00',
      'Sitter 2027-01-14 9:00',
      'Sitter 2027-01-28 9:00',
    ]);
  });

  it('leaves out times already past and sorts same-time bills by name', () => {
    const times = billReminderTimes(
      [
        { name: 'B', nextDate: '2026-12-20', frequency: 'yearly' },
        { name: 'A', nextDate: '2026-12-20', frequency: 'yearly' },
        { name: 'Late', nextDate: '2026-12-17', frequency: 'yearly' },
      ],
      now,
    );
    expect(keys(times)).toEqual(['A 2026-12-18 9:00', 'B 2026-12-18 9:00']);
  });

  it('can remind earlier: 5 days before', () => {
    const times = billReminderTimes(
      [{ name: 'Rent', nextDate: '2027-01-01', frequency: 'monthly', dueDay: 1 }],
      now,
      5,
    );
    expect(keys(times)).toEqual(['Rent 2026-12-27 9:00']);
  });
});
