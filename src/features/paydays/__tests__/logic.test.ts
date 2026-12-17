import type { RecurringItem } from '@/types';

import { duePaychecks, paidOnDays, reminderInputs } from '../logic';

const item = (overrides: Partial<RecurringItem>): RecurringItem => ({
  id: 'id',
  name: 'Josue’s paycheck',
  template: { type: 'income', amountCents: 259600, memberId: 'u1' },
  frequency: 'biweekly',
  nextDate: '2026-12-18',
  remind: true,
  estimate: true,
  ...overrides,
});

describe('duePaychecks', () => {
  it('returns income whose payday has come, oldest first', () => {
    const items = [
      item({ id: 'later', nextDate: '2026-12-20' }),
      item({ id: 'b', name: 'Partner’s paycheck', nextDate: '2026-12-16' }),
      item({ id: 'a', name: 'Josue’s paycheck', nextDate: '2026-12-16' }),
      item({ id: 'old', nextDate: '2026-12-02' }),
      item({ id: 'off', nextDate: '2026-12-01', remind: false }),
      item({
        id: 'bill',
        nextDate: '2026-12-01',
        template: { type: 'debt_payment', amountCents: 35000, memberId: 'u1' },
      }),
    ];
    expect(duePaychecks(items, '2026-12-16').map((i) => i.id)).toEqual(['old', 'a', 'b']);
  });
});

describe('paidOnDays', () => {
  it('shows at least a week, and a few days before a late payday', () => {
    expect(paidOnDays('2026-12-16', '2026-12-16')).toBe(7);
    expect(paidOnDays('2026-12-02', '2026-12-16')).toBe(18);
    expect(paidOnDays('2026-01-01', '2026-12-16')).toBe(62);
  });
});

describe('reminderInputs', () => {
  it('splits paydays and bills, skipping ones without reminders', () => {
    const result = reminderInputs([
      item({ id: 'pay', dueDay: undefined }),
      item({
        id: 'car',
        name: 'Car loan',
        frequency: 'monthly',
        dueDay: 15,
        template: { type: 'debt_payment', amountCents: 35000, memberId: 'u1' },
      }),
      item({ id: 'quiet', remind: false }),
    ]);
    expect(result.paydays).toEqual([
      { nextDate: '2026-12-18', frequency: 'biweekly', dueDay: undefined },
    ]);
    expect(result.bills).toEqual([
      { name: 'Car loan', nextDate: '2026-12-18', frequency: 'monthly', dueDay: 15 },
    ]);
  });
});
