import type { Entry, RecurringItem } from '@/types';

import {
  billsStillDue,
  calendarWeeks,
  dayByCategory,
  dayQuestions,
  noSpendCount,
  spendingPattern,
  startDay,
  upcomingByDay,
  type CalendarDay,
} from '../calendar';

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

  it('marks bills paid on their day', () => {
    const paid = entry({ id: 'p', date: '2026-12-01', recurringId: 'rent', amountCents: 120000 });
    const days = calendarWeeks({
      ...base,
      entries: [...base.entries, paid],
      recurring: [item({ nextDate: '2027-01-28' }), pay],
      weekStartsOn: 0,
    }).flat();
    expect(days.find((d) => d.date === '2026-12-01')!.paidBills).toEqual(['Rent']);
    expect(days.find((d) => d.date === '2026-12-03')!.paidBills).toEqual([]);
  });

  it('shows one category only: its spending and bills, no money in or dots', () => {
    const days = calendarWeeks({
      ...base,
      entries: [
        ...base.entries,
        entry({ id: 'f', date: '2026-12-04', categoryId: 'food', amountCents: 3000 }),
      ],
      weekStartsOn: 0,
      categoryId: 'food',
    }).flat();
    const day = (date: string) => days.find((d) => d.date === date)!;
    expect(day('2026-12-04').outCents).toBe(3000);
    expect(day('2026-12-03').outCents).toBe(0);
    expect(day('2026-12-05').inCents).toBe(0);
    expect(days.some((d) => d.noSpend)).toBe(false);
    expect(day('2026-12-28').upcoming).toEqual([]);
    const rent = calendarWeeks({ ...base, weekStartsOn: 0, categoryId: 'rent' }).flat();
    expect(rent.find((d) => d.date === '2026-12-28')!.upcoming).toHaveLength(1);
  });

  it('counts the days with nothing spent', () => {
    // From the 2nd (start) to the 21st, all but the 3rd.
    expect(noSpendCount(calendarWeeks({ ...base, weekStartsOn: 0 }))).toBe(19);
  });

  it('adds up the bills still due this month', () => {
    expect(billsStillDue(base.recurring, base.entries, '2026-12', '2026-12-22')).toBe(120000);
    expect(billsStillDue([pay], base.entries, '2026-12', '2026-12-22')).toBe(0);
  });
});

describe('spending pattern', () => {
  // Saturdays in November and December 2026: Nov 7, 14, 21, 28, Dec 5, 12.
  const saturdays = [
    '2026-11-07',
    '2026-11-14',
    '2026-11-21',
    '2026-11-28',
    '2026-12-05',
    '2026-12-12',
  ];
  const weekdays = [
    '2026-11-10',
    '2026-11-18',
    '2026-11-26',
    '2026-12-02',
    '2026-12-09',
    '2026-12-16',
  ];
  const spent = [
    ...saturdays.map((date, i) => entry({ id: `s${i}`, date, amountCents: 8000 })),
    ...weekdays.map((date, i) => entry({ id: `w${i}`, date, amountCents: 2000 })),
  ];

  it('finds the weekday that holds most of the spending', () => {
    const pattern = spendingPattern(spent, '2026-12-22');
    expect(pattern?.weekday).toBe(6);
    expect(pattern?.share).toBeCloseTo(0.8);
  });

  it('needs enough days, enough expenses and a clear winner', () => {
    expect(spendingPattern(spent.slice(0, 9), '2026-12-22')).toBeNull();
    expect(spendingPattern(spent, '2026-11-30')).toBeNull();
    const even = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((i) =>
      entry({ id: `e${i}`, date: `2026-11-${String(i * 2 + 1).padStart(2, '0')}` }),
    );
    expect(spendingPattern(even, '2026-12-22')).toBeNull();
    const free = spent.map((e) => ({ ...e, amountCents: 0 }));
    expect(spendingPattern(free, '2026-12-22')).toBeNull();
  });

  it('leaves out bills and debt payments', () => {
    const bills = spent.map((e) => ({ ...e, recurringId: 'rent' }));
    expect(spendingPattern(bills, '2026-12-22')).toBeNull();
  });
});

describe('day donut', () => {
  it("adds up one day's expenses by category", () => {
    const entries = [
      entry({ id: 'a', categoryId: 'food', amountCents: 1200 }),
      entry({ id: 'b', categoryId: 'food', amountCents: 800 }),
      entry({ id: 'c', categoryId: 'gas', amountCents: 4000 }),
      entry({ id: 'd', categoryId: 'food', date: '2026-12-04', amountCents: 999 }),
      entry({ id: 'e', type: 'income', categoryId: 'salary', amountCents: 5000 }),
      entry({ id: 'f', type: 'debt_payment', accountId: 'card', amountCents: 3000 }),
      entry({ id: 'g', categoryId: undefined, amountCents: 100 }),
    ];
    expect(dayByCategory(entries, '2026-12-03')).toEqual({ food: 2000, gas: 4000 });
    expect(dayByCategory(entries, '2026-12-10')).toEqual({});
  });
});

describe('day questions for Coach', () => {
  const blank: CalendarDay = {
    date: '2026-12-16',
    inMonth: true,
    inCents: 0,
    outCents: 0,
    noSpend: false,
    upcoming: [],
    paidBills: [],
  };
  const names = { food: 'Food', gas: 'Gas', fun: 'Fun', kids: 'Kids' };
  const ask = (day: Partial<CalendarDay>, dayEntries: Entry[] = []) =>
    dayQuestions({
      day: { ...blank, ...day },
      dayEntries,
      categoryNames: names,
      today: '2026-12-22',
      month: '2026-12',
    });

  it('puts what was spent in the question, biggest categories first', () => {
    const spent = [
      entry({ id: 'a', categoryId: 'food', amountCents: 2000 }),
      entry({ id: 'b', categoryId: 'gas', amountCents: 4500 }),
      entry({ id: 'c', categoryId: 'fun', amountCents: 500 }),
      entry({ id: 'd', categoryId: 'kids', amountCents: 300 }),
      entry({ id: 'e', categoryId: 'gone', amountCents: 100 }),
    ];
    expect(ask({ outCents: 7400 }, spent).slice(0, 2)).toEqual([
      'I spent $74 on Dec 16 (Gas, Food, Fun). Was that a lot for us?',
      'How does what I spent on Dec 16 fit my plan for December?',
    ]);
    const debtOnly = [entry({ type: 'debt_payment', accountId: 'card', amountCents: 5000 })];
    expect(ask({ outCents: 5000 }, debtOnly)[0]).toBe(
      'I spent $50 on Dec 16. Was that a lot for us?',
    );
  });

  it('asks about a day with nothing spent, bills and paydays ahead, and money in', () => {
    expect(ask({ noSpend: true }).slice(0, 1)).toEqual([
      'I spent nothing on Dec 16. How can I have more days like that?',
    ]);
    const rent = item({});
    const payItem = pay;
    expect(
      ask({
        date: '2026-12-28',
        upcoming: [
          { item: rent, kind: 'bill', amountCents: 120000 },
          { item: payItem, kind: 'payday', amountCents: null },
        ],
      }).slice(0, 2),
    ).toEqual([
      'I have $1,200 of bills due on Dec 28 (Rent). Will I have enough?',
      'Payday is on Dec 28. How should I split this paycheck?',
    ]);
    expect(ask({ inCents: 200000 }).slice(0, 1)).toEqual([
      'I got $2,000 on Dec 16. How should I use it?',
    ]);
  });

  it('falls back to calendar questions on a quiet day', () => {
    expect(ask({})).toEqual([
      'How can I have more no-spend days?',
      'How much can I still spend this month?',
      'How was my spending this week?',
    ]);
    const past = dayQuestions({
      day: { ...blank, date: '2026-11-16' },
      dayEntries: [],
      categoryNames: names,
      today: '2026-12-22',
      month: '2026-11',
    });
    expect(past).toEqual(['How can I have more no-spend days?']);
  });
});
