import type { Entry, RecurringItem } from '@/types';

import {
  countInChoices,
  defaultPaidOn,
  duePaychecks,
  matchPayday,
  paidOnChoices,
  paydayChoices,
  isFirstPayday,
  markFirstPayday,
  recordedPayDate,
  otherIncome,
  paidOnDays,
  incomeTotals,
  paychecksForMonth,
  reminderInputs,
  soonestPayday,
} from '../logic';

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

const paid = (overrides: Partial<Entry>): Entry => ({
  id: 'e1',
  type: 'income',
  amountCents: 251000,
  date: '2026-12-06',
  month: '2026-12',
  memberId: 'u2',
  recurringId: 'josue',
  createdAt: null,
  updatedAt: null,
  ...overrides,
});

describe('paychecksForMonth', () => {
  const today = '2026-12-18';
  // Every 2 weeks: Dec 5 (logged on the 6th, $2,510) and Dec 19 still to come.
  const josue = item({ id: 'josue', nextDate: '2026-12-19' });
  // Monthly on the 15th: passed on Dec 15, not logged.
  const kerene = item({
    id: 'kerene',
    name: 'Kerene’s paycheck',
    frequency: 'monthly',
    dueDay: 15,
    nextDate: '2026-12-15',
    template: { type: 'income', amountCents: 300000, memberId: 'u1' },
  });
  // Monthly on the 1st: "No paycheck this time" for Dec 1 (not shown), next on Jan 1.
  const side = item({
    id: 'side',
    name: 'Side job',
    frequency: 'monthly',
    dueDay: 1,
    nextDate: '2027-01-01',
    estimate: false,
    template: { type: 'income', amountCents: 40000, memberId: 'u1' },
  });
  const rent = item({
    id: 'rent',
    template: { type: 'expense', amountCents: 98404, memberId: 'u1' },
  });
  const entries = [paid({})];

  it('shows each paycheck’s paydays: received, not logged and coming', () => {
    const list = paychecksForMonth([side, rent, kerene, josue], entries, '2026-12', today);
    // Soonest next payday first; the paycheck waiting to be logged (no next) last.
    expect(list.map((s) => s.item.id)).toEqual(['josue', 'side', 'kerene']);

    const [j, s, k] = list;
    // No amount guessed for a payday still to come; "Enter" opens 2 days before it.
    expect(j.lines.map((l) => [l.date, l.state, l.amountCents, l.canEnter])).toEqual([
      ['2026-12-06', 'received', 251000, false],
      ['2026-12-19', 'coming', null, true],
    ]);
    expect(j.last?.date).toBe('2026-12-06');
    expect(j.next).toEqual({ date: '2026-12-19', inMonth: true });

    expect(s.lines).toEqual([]);
    expect(s.last).toBeNull();
    expect(s.next).toEqual({ date: '2027-01-01', inMonth: false });

    expect(k.lines.map((l) => [l.date, l.state, l.canEnter])).toEqual([
      ['2026-12-15', 'missed', true],
    ]);
    expect(k.next).toBeNull();
  });

  it('adds up paychecks, other income and the total, and counts paydays not logged', () => {
    const list = paychecksForMonth([side, kerene, josue], entries, '2026-12', today);
    const bonus = paid({ id: 'b', recurringId: undefined, amountCents: 30000 });
    expect(incomeTotals(list, [bonus])).toEqual({
      paychecksCents: 251000,
      otherCents: 30000,
      totalCents: 281000,
      missed: 1,
    });
  });

  it('opens "Enter" only from 2 days before the next payday', () => {
    const at = (nextDate: string) =>
      paychecksForMonth([item({ nextDate })], [], '2026-12', today)[0].lines.find(
        (l) => l.date === nextDate,
      )?.canEnter;
    expect(at('2026-12-20')).toBe(true);
    expect(at('2026-12-21')).toBe(false);
  });

  it('marks payday as today, and keeps a payday left from last month in this month', () => {
    const late = item({ id: 'late', frequency: 'monthly', dueDay: 28, nextDate: '2026-11-28' });
    const [l] = paychecksForMonth([late], [], '2026-12', today);
    expect(l.lines.map((x) => [x.date, x.state, x.canEnter])).toEqual([
      ['2026-11-28', 'missed', true],
      ['2026-12-28', 'coming', false],
    ]);
    // Looking at a later month doesn't pull it in again.
    const [jan] = paychecksForMonth([late], [], '2027-01', today);
    expect(jan.lines.map((x) => x.date)).toEqual(['2027-01-28']);

    const [t] = paychecksForMonth([item({ nextDate: today })], [], '2026-12', today);
    expect(t.lines.find((x) => x.date === today)).toMatchObject({ state: 'today', canEnter: true });
  });

  it('counts an extra paycheck logged beyond the expected paydays', () => {
    const extra = paid({ id: 'e2', date: '2026-12-12', amountCents: 50000 });
    const [j] = paychecksForMonth([josue], [paid({}), extra], '2026-12', today);
    expect(j.lines.filter((l) => l.state === 'received').map((l) => l.date)).toEqual([
      '2026-12-06',
      '2026-12-12',
    ]);
    expect(j.last?.amountCents).toBe(50000);
  });
});

describe('paychecksForMonth with a payday before the paycheck was added', () => {
  it('shows the logged paycheck once, and not the earlier payday', () => {
    const josue = item({ id: 'josue', nextDate: '2026-12-30' }); // Dec 2, 16, 30
    const [j] = paychecksForMonth(
      [josue],
      [paid({ date: '2026-12-16', amountCents: 200000 })],
      '2026-12',
      '2026-12-18',
    );
    expect(j.lines.map((l) => [l.date, l.state])).toEqual([
      ['2026-12-16', 'received'],
      ['2026-12-30', 'coming'],
    ]);
  });
});

describe('otherIncome', () => {
  it('lists income that is not one of the paychecks, by date', () => {
    const josue = item({ id: 'josue' });
    const bonus = paid({ id: 'b', recurringId: undefined, note: 'Bonus', date: '2026-12-10' });
    const refund = paid({ id: 'r', recurringId: undefined, note: 'Refund', date: '2026-12-02' });
    const spent = paid({ id: 's', type: 'expense', recurringId: undefined });
    const nov = paid({ id: 'n', recurringId: undefined, month: '2026-11', date: '2026-11-30' });
    expect(
      otherIncome([josue], [paid({}), bonus, refund, spent, nov], '2026-12').map((e) => e.id),
    ).toEqual(['r', 'b']);
  });
});

describe('soonestPayday', () => {
  it('is the next payday still ahead across paychecks, or null', () => {
    const items = [
      item({ id: 'a', nextDate: '2026-12-26' }),
      item({ id: 'b', nextDate: '2026-12-19' }),
      item({ id: 'old', nextDate: '2026-12-01' }),
      item({
        id: 'bill',
        nextDate: '2026-12-18',
        template: { type: 'expense', amountCents: 1, memberId: 'u' },
      }),
    ];
    expect(soonestPayday(items, '2026-12-18')).toBe('2026-12-19');
    expect(soonestPayday([], '2026-12-18')).toBeNull();
  });
});

describe('counting a paycheck in another month', () => {
  it('offers last month or this month for a paycheck from last month', () => {
    expect(countInChoices('2026-11-30', '2026-12-21')).toEqual(['2026-11', '2026-12']);
  });

  it('offers no choice for a paycheck from this month', () => {
    expect(countInChoices('2026-12-04', '2026-12-21')).toBeNull();
  });

  it('keeps the day it came, or uses the 1st of the month it counts in', () => {
    expect(recordedPayDate('2026-11-30', '2026-11')).toBe('2026-11-30');
    expect(recordedPayDate('2026-11-30', '2026-12')).toBe('2026-12-01');
  });

  it('remembers the paychecks just made in onboarding', () => {
    expect(isFirstPayday('new-paycheck')).toBe(false);
    markFirstPayday('new-paycheck');
    expect(isFirstPayday('new-paycheck')).toBe(true);
  });
});

describe('Quick add paydays', () => {
  // Every 2 weeks: Dec 5 (before the person started, logged on the 6th) and Dec 19 next.
  const josue = item({ id: 'josue', nextDate: '2026-12-19' });
  const logged = [paid({ date: '2026-12-06' })];

  it('offers paydays that have come, and the next one a few days early', () => {
    expect(paydayChoices(josue, logged, '2026-12', '2026-12-18')).toEqual([
      { date: '2026-12-05', received: true, isNext: false },
      { date: '2026-12-19', received: false, isNext: true },
    ]);
    expect(paydayChoices(josue, [], '2026-12', '2026-12-10')).toEqual([
      { date: '2026-12-05', received: false, isNext: false },
    ]);
  });

  it('offers a past month’s paydays, and none after the next one', () => {
    expect(paydayChoices(josue, [], '2026-11', '2026-12-18').map((c) => c.date)).toEqual([
      '2026-11-07',
      '2026-11-21',
    ]);
    const earlier = item({ id: 'josue', nextDate: '2026-12-05' });
    expect(paydayChoices(earlier, [], '2026-12', '2026-12-30').map((c) => c.date)).toEqual([
      '2026-12-05',
    ]);
  });

  it('matches another day to the nearest payday', () => {
    const choices = paydayChoices(josue, logged, '2026-12', '2026-12-18');
    expect(matchPayday(choices, '2026-12-17')).toEqual({ kind: 'open', choice: choices[1] });
    expect(matchPayday(choices, '2026-12-07')).toEqual({ kind: 'received' });
    expect(matchPayday(choices, '2026-12-12')).toEqual({ kind: 'none' });
  });

  it('keeps Paid on within a few days, before today and in the month', () => {
    expect(paidOnChoices('2026-12-19', '2026-12-18')).toEqual([
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
    ]);
    expect(paidOnChoices('2026-12-01', '2026-12-20')).toEqual([
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
    ]);
    expect(defaultPaidOn('2026-12-19', '2026-12-18')).toBe('2026-12-18');
    expect(defaultPaidOn('2026-12-05', '2026-12-18')).toBe('2026-12-05');
  });
});
