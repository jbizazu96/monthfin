import type { Entry, RecurringItem } from '@/types';

import { calendarWeeks, startDay, upcomingByDay } from '../calendar';

function item(partial: Partial<RecurringItem>): RecurringItem {
  return {
    id: 'rent',
    name: 'Rent',
    template: { type: 'expense', amountCents: 120000, categoryId: 'rent', memberId: 'u' },
    frequency: 'monthly',
    dueDay: 28,
    nextDate: '2026-12-28',
    remind: true,
    ...partial,
  };
}

function entry(partial: Partial<Entry>): Entry {
  return {
    id: 'e',
    type: 'expense',
    amountCents: 2500,
    date: '2026-12-03',
    month: '2026-12',
    memberId: 'u',
    createdAt: null,
    updatedAt: null,
    ...partial,
  };
}

const pay = item({
  id: 'pay',
  name: 'Pay',
  template: { type: 'income', amountCents: 200000, categoryId: 'salary', memberId: 'u' },
  frequency: 'biweekly',
  dueDay: undefined,
  nextDate: '2026-12-19',
});

describe('calendar', () => {
  const base = {
    month: '2026-12',
    entries: [
      entry({ id: 'a', date: '2026-12-03', amountCents: 2500 }),
      entry({ id: 'b', date: '2026-12-03', type: 'debt_payment', amountCents: 10000 }),
      entry({ id: 'c', date: '2026-12-05', type: 'income', amountCents: 200000 }),
      entry({ id: 'd', date: '2026-12-06', type: 'savings_deposit', amountCents: 5000 }),
    ],
    recurring: [item({}), pay],
    today: '2026-12-22',
    startDate: '2026-12-02',
  };

  it('starts weeks on Sunday in English and Monday in French, with whole weeks', () => {
    const sunday = calendarWeeks({ ...base, weekStartsOn: 0 });
    // December 1, 2026 is a Tuesday.
    expect(sunday[0]![0]!.date).toBe('2026-11-29');
    expect(sunday[0]![0]!.inMonth).toBe(false);
    expect(sunday[sunday.length - 1]![6]!.date).toBe('2027-01-02');
    expect(sunday.every((w) => w.length === 7)).toBe(true);
    const monday = calendarWeeks({ ...base, weekStartsOn: 1 });
    expect(monday[0]![0]!.date).toBe('2026-11-30');
    expect(monday[monday.length - 1]![6]!.date).toBe('2027-01-03');
  });

  it('ends right at the month when it fills the last week', () => {
    // February 2026: Sunday the 1st to Saturday the 28th.
    const weeks = calendarWeeks({ ...base, month: '2026-02', weekStartsOn: 0 });
    expect(weeks).toHaveLength(4);
  });

  it('adds up money in and out, and marks days with nothing spent', () => {
    const days = calendarWeeks({ ...base, weekStartsOn: 0 }).flat();
    const day = (date: string) => days.find((d) => d.date === date)!;
    expect(day('2026-12-03')).toMatchObject({ outCents: 12500, inCents: 0, noSpend: false });
    expect(day('2026-12-05')).toMatchObject({ inCents: 200000, outCents: 0, noSpend: true });
    // A savings deposit is not spending.
    expect(day('2026-12-06').noSpend).toBe(true);
    // Before the budget started, today and later: no dot.
    expect(day('2026-12-01').noSpend).toBe(false);
    expect(day('2026-12-22').noSpend).toBe(false);
    expect(day('2026-12-23').noSpend).toBe(false);
    expect(day('2026-11-29').noSpend).toBe(false);
    const noStart = calendarWeeks({ ...base, startDate: null, weekStartsOn: 0 }).flat();
    expect(noStart.some((d) => d.noSpend)).toBe(false);
  });

  it('shows bills and paydays still to come, with no amount guessed for pay', () => {
    const days = calendarWeeks({ ...base, weekStartsOn: 0 }).flat();
    expect(days.find((d) => d.date === '2026-12-28')!.upcoming).toEqual([
      { item: base.recurring[0], kind: 'bill', amountCents: 120000 },
    ]);
    expect(days.find((d) => d.date === '2027-01-02')!.upcoming).toEqual([]);
    // The 19th is past and the next payday is in January; an item without a template is skipped.
    const byDay = upcomingByDay(
      [pay, item({ id: 'x', template: undefined as never })],
      '2026-12',
      '2026-12-22',
    );
    expect(byDay).toEqual({});
    const january = upcomingByDay([pay, item({})], '2027-01', '2026-12-22');
    expect(january['2027-01-02']).toEqual([{ item: pay, kind: 'payday', amountCents: null }]);
    expect(january['2027-01-28']![0]!.kind).toBe('bill');
  });

  it('sorts bills before paydays on the same day', () => {
    const sameDay = upcomingByDay(
      [
        pay,
        item({ name: 'Water', id: 'w', nextDate: '2027-01-02', dueDay: 2 }),
        item({ name: 'Gym', id: 'g', nextDate: '2027-01-02', dueDay: 2 }),
      ],
      '2027-01',
      '2026-12-22',
    );
    expect(sameDay['2027-01-02']!.map((u) => u.item.name)).toEqual(['Gym', 'Water', 'Pay']);
  });

  it('opens on today, else the last day with entries', () => {
    expect(startDay('2026-12', '2026-12-22', [])).toBe('2026-12-22');
    expect(
      startDay('2026-11', '2026-12-22', [
        entry({ date: '2026-11-04', month: '2026-11' }),
        entry({ date: '2026-11-20', month: '2026-11' }),
      ]),
    ).toBe('2026-11-20');
    expect(startDay('2026-10', '2026-12-22', [])).toBeNull();
  });
});
