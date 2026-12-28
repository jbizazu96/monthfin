import type { Win } from '@/features/wins/logic';
import type { MonthSummary } from '@/types';

import {
  incomeUse,
  reviewYearFor,
  reviewYears,
  yearQuestions,
  yearReview,
  type YearReviewInput,
} from '../year';

const month = (over: Partial<MonthSummary> = {}): MonthSummary => ({
  incomeCents: 400000,
  spentCents: 250000,
  savedCents: 20000,
  debtPaidCents: 30000,
  newDebtCents: 0,
  byCategory: {},
  entryCount: 10,
  ...over,
});

const win = (id: string): Win => ({ id, title: id, body: '', icon: 'star' });

const input = (over: Partial<YearReviewInput> = {}): YearReviewInput => ({
  year: 2026,
  months: {
    '2025-12': month({ incomeCents: 9900000 }),
    '2026-01': month({ byCategory: { food: 60000, rent: 150000, pay: 400000 } }),
    '2026-02': month({
      incomeCents: 500000,
      byCategory: { food: 40000, rent: 150000, fun: 20000 },
    }),
    '2026-03': month({ entryCount: 0, incomeCents: 0 }),
  },
  categories: [
    { id: 'rent', name: 'Rent', kind: 'expense' },
    { id: 'food', name: 'Food', kind: 'expense' },
    { id: 'fun', name: 'Fun', kind: 'expense' },
    { id: 'gas', name: 'Gas', kind: 'expense' },
    { id: 'kids', name: 'Kids', kind: 'expense' },
    { id: 'pay', name: 'Paycheck', kind: 'income' },
  ],
  budgets: [{ id: '2026-01', plannedCents: { food: 50000, rent: 150000, gas: 0 } }],
  checkins: ['2025-12', '2026-01', '2026-02'],
  earned: [win('streak-7'), win('checkin-1'), win('goal-25')],
  record: { 'streak-7': '2025-11-02', 'checkin-1': '2026-02-01', 'goal-25': '2026-06-10' },
  ...over,
});

describe('yearReview', () => {
  it('adds up the year’s logged months', () => {
    const review = yearReview(input());
    expect(review.monthsLogged).toBe(2);
    expect(review.incomeCents).toBe(900000);
    expect(review.spentCents).toBe(560000);
    expect(review.savedCents).toBe(40000);
    expect(review.debtPaidCents).toBe(60000);
    expect(review.leftCents).toBe(300000);
    expect(review.bestMonth).toEqual({ month: '2026-02', leftCents: 200000 });
    expect(review.topCategories).toEqual([
      { name: 'Rent', amountCents: 300000, share: 300000 / 420000 },
      { name: 'Food', amountCents: 100000, share: 100000 / 420000 },
      { name: 'Fun', amountCents: 20000, share: 20000 / 420000 },
    ]);
    // January: food over its plan; February: within (40,000 of 50,000).
    expect(review.monthsPlanned).toBe(2);
    expect(review.monthsWithinPlan).toBe(1);
    expect(review.checkins).toBe(2);
    expect(review.wins.map((w) => w.id)).toEqual(['checkin-1', 'goal-25']);
  });

  it('keeps the top three and needs two months for a best month', () => {
    const review = yearReview(
      input({
        months: { '2026-05': month({ byCategory: { food: 4, rent: 3, fun: 2, kids: 1 } }) },
        budgets: [],
        record: null,
      }),
    );
    expect(review.topCategories.map((c) => c.name)).toEqual(['Food', 'Rent', 'Fun']);
    expect(review.bestMonth).toBeNull();
    expect(review.monthsPlanned).toBe(0);
    expect(review.wins).toEqual([]);
  });

  it('is empty for a year with nothing logged', () => {
    const review = yearReview(input({ year: 2024 }));
    expect(review.monthsLogged).toBe(0);
    expect(review.leftCents).toBe(0);
    expect(review.topCategories).toEqual([]);
  });

  it('keeps the first best month on a tie', () => {
    const review = yearReview(
      input({ months: { '2026-01': month(), '2026-02': month() }, budgets: [] }),
    );
    expect(review.bestMonth?.month).toBe('2026-01');
  });
});

describe('yearReview extras', () => {
  it('adds the year by category, the share kept, the lightest month and all twelve months', () => {
    const review = yearReview(input());
    expect(review.byCategory).toEqual({ food: 100000, rent: 300000, pay: 400000, fun: 20000 });
    expect(review.expensesCents).toBe(500000);
    expect(review.keptShare).toBeCloseTo((900000 - 560000) / 900000);
    expect(review.lightestMonth).toEqual({ month: '2026-01', spentCents: 280000 });
    expect(review.months).toHaveLength(12);
    expect(review.months[0]).toEqual({
      month: '2026-01',
      logged: true,
      leftCents: 100000,
      withinPlan: false,
    });
    expect(review.months[1]).toMatchObject({ month: '2026-02', withinPlan: true });
    expect(review.months[2]).toEqual({
      month: '2026-03',
      logged: false,
      leftCents: 0,
      withinPlan: null,
    });
  });

  it('has no share kept without income, and no lightest month with one month', () => {
    const review = yearReview(
      input({ months: { '2026-05': month({ incomeCents: 0 }) }, budgets: [] }),
    );
    expect(review.keptShare).toBeNull();
    expect(review.lightestMonth).toBeNull();
    expect(review.months[4].withinPlan).toBeNull();
  });
});

describe('incomeUse', () => {
  it('splits the income and leaves out empty parts', () => {
    expect(
      incomeUse({ expensesCents: 500, debtPaidCents: 0, savedCents: 100, leftCents: 50 }),
    ).toEqual([
      { id: 'expenses', cents: 500 },
      { id: 'saved', cents: 100 },
      { id: 'left', cents: 50 },
    ]);
    expect(
      incomeUse({ expensesCents: 500, debtPaidCents: 20, savedCents: 0, leftCents: -50 }),
    ).toEqual([
      { id: 'expenses', cents: 500 },
      { id: 'debt', cents: 20 },
    ]);
  });
});

describe('yearQuestions', () => {
  it('asks about the year, the top category and next year', () => {
    expect(yearQuestions(2026, 'Rent')).toEqual(
      expect.arrayContaining([
        'How did my 2026 go?',
        'How can I spend less on Rent next year?',
        'What should I change in 2027?',
      ]),
    );
    expect(yearQuestions(2026, null)[1]).toBe('Where did most of my money go this year?');
  });
});

describe('reviewYearFor', () => {
  it('shows from December 15 through January', () => {
    expect(reviewYearFor('2026-12-14')).toBeNull();
    expect(reviewYearFor('2026-12-15')).toBe(2026);
    expect(reviewYearFor('2026-12-31')).toBe(2026);
    expect(reviewYearFor('2027-01-31')).toBe(2026);
    expect(reviewYearFor('2027-02-01')).toBeNull();
  });
});

describe('reviewYears', () => {
  it('lists each year with entries, newest first', () => {
    const months = {
      '2025-11': month(),
      '2025-12': month(),
      '2026-03': month({ entryCount: 0 }),
      '2026-12': month(),
      '2027-01': month(),
      '2028-01': month(),
    };
    expect(reviewYears(months, '2027-01-02')).toEqual([
      { year: 2027, monthsLogged: 1, current: true },
      { year: 2026, monthsLogged: 1, current: false },
      { year: 2025, monthsLogged: 2, current: false },
    ]);
    expect(reviewYears({}, '2027-01-02')).toEqual([]);
  });
});
