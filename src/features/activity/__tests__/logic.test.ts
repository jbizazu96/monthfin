import { categoryStatus, emptySummary } from '@/lib/money';
import type { MonthSummary } from '@/types';

import {
  averageLeftOver,
  busiestCategory,
  categoryTrend,
  trendMonths,
  budgetColors,
  categoryAverage,
  categoryRows,
  chartBars,
  daysLeftInMonth,
  debtSummary,
  monthsEndingAt,
  planForMonth,
  spendingCompare,
  spendingSlices,
  suggestedPlan,
  withinPlan,
} from '../logic';

const summary = (over: Partial<MonthSummary>): MonthSummary => ({
  ...emptySummary(),
  entryCount: 1,
  ...over,
});

const summaries = {
  '2026-10': summary({ incomeCents: 800000, spentCents: 500000, byCategory: { food: 60000 } }),
  '2026-11': summary({
    incomeCents: 800000,
    spentCents: 550000,
    debtPaidCents: 50000,
    byCategory: { food: 58000 },
  }),
  '2026-12': summary({ incomeCents: 400000, spentCents: 100000, byCategory: { food: 61200 } }),
};

describe('activity logic', () => {
  it('lists the months ending at the chosen one, across years', () => {
    expect(monthsEndingAt('2027-02', 4)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
  });

  it('builds chart bars in dollars, counting debt payments as spending', () => {
    const bars = chartBars(['2026-09', '2026-11'], summaries);
    expect(bars[0]).toEqual({ month: '2026-09', label: 'Sep', income: 0, spent: 0 });
    expect(bars[1]).toEqual({ month: '2026-11', label: 'Nov', income: 8000, spent: 6000 });
  });

  it('averages money left over months with entries only', () => {
    expect(averageLeftOver(['2026-09', '2026-10', '2026-11'], summaries)).toBe(250000);
    expect(averageLeftOver(['2026-01'], summaries)).toBeNull();
  });

  it('carries the latest plan forward to later months', () => {
    const budgets = [
      { id: '2026-10', plannedCents: { food: 50000 } },
      { id: '2026-12', plannedCents: { food: 55000 } },
    ];
    expect(planForMonth(budgets, '2026-11')).toEqual({ food: 50000 });
    expect(planForMonth(budgets, '2027-03')).toEqual({ food: 55000 });
    expect(planForMonth(budgets, '2026-01')).toEqual({});
  });

  it('shows expense categories with a plan or spending, in order', () => {
    const rows = categoryRows(
      [
        { id: 'pay', name: 'Paycheck', icon: 'briefcase', kind: 'income' },
        { id: 'food', name: 'Food', icon: 'shopping-cart', kind: 'expense' },
        { id: 'car', name: 'Car', icon: 'car', kind: 'expense' },
        { id: 'pets', name: 'Pets', icon: 'circle', kind: 'expense' },
        { id: 'gym', name: 'Gym', icon: 'circle', kind: 'expense' },
      ],
      { food: 50000, car: 30000 },
      { food: 61200, pets: 4000 },
    );
    expect(rows.map((r) => [r.category.id, r.status.state])).toEqual([
      ['food', 'over'],
      ['car', 'on_track'],
      ['pets', 'over'],
    ]);
  });

  it('counts the days left only in the current month', () => {
    expect(daysLeftInMonth('2026-12', '2026-12-16')).toBe(15);
    expect(daysLeftInMonth('2026-12', '2026-12-31')).toBe(0);
    expect(daysLeftInMonth('2026-11', '2026-12-16')).toBeNull();
  });

  it('averages a category over earlier months with entries', () => {
    expect(categoryAverage('food', '2026-12', summaries)).toBe(59000);
    expect(categoryAverage('food', '2026-10', summaries)).toBeNull();
    expect(categoryAverage('gym', '2026-12', summaries)).toBe(0);
  });

  it('rounds a suggested plan up to the next $25', () => {
    expect(suggestedPlan(59000)).toBe(60000);
    expect(suggestedPlan(57500)).toBe(57500);
    expect(suggestedPlan(1)).toBe(2500);
  });

  it('sums debt left and finds the debt-free month', () => {
    const accounts = [
      {
        id: 'car',
        name: 'Car',
        type: 'debt' as const,
        openingBalanceCents: 120000,
        openedOn: '2026-12-01',
        minPaymentCents: 10000,
      },
      {
        id: 'sv',
        name: 'Fund',
        type: 'savings' as const,
        openingBalanceCents: 0,
        openedOn: '2026-12-01',
      },
    ];
    const car = { account: accounts[0], leftCents: 100000, paceCents: 10000 };
    expect(debtSummary([car], '2026-12')).toEqual({
      leftCents: 100000,
      debtFreeMonth: '2027-10',
    });
    expect(debtSummary([], '2026-12')).toBeNull();
    const stuck = { ...car, account: { ...accounts[0], interestRate: 99 }, paceCents: 100 };
    expect(debtSummary([stuck], '2026-12')?.debtFreeMonth).toBeNull();
  });
});

describe('budgetColors', () => {
  it('is red over the plan, green exactly at it, harvest below it', () => {
    expect(budgetColors({ plannedCents: 10000, actualCents: 10001 })).toEqual({
      bar: 'over',
      text: 'overInk',
    });
    expect(budgetColors({ plannedCents: 10000, actualCents: 10000 })).toEqual({
      bar: 'evergreen',
      text: 'evergreen',
    });
    expect(budgetColors({ plannedCents: 10000, actualCents: 9000 })).toEqual({
      bar: 'harvest',
      text: 'ink',
    });
    expect(budgetColors({ plannedCents: 0, actualCents: 500 }).text).toBe('ink');
  });
});

describe('spendingSlices', () => {
  const item = (id: string, cents: number, color: 'green' | 'blue' | 'amber' = 'green') => ({
    id,
    name: id,
    cents,
    color,
  });

  it('is empty when nothing was spent', () => {
    expect(spendingSlices([item('food', 0)], 'Other')).toEqual([]);
  });

  it('puts the biggest first and goes around the circle once', () => {
    const slices = spendingSlices([item('food', 10000), item('rent', 30000, 'blue')], 'Other');
    expect(slices.map((s) => s.id)).toEqual(['rent', 'food']);
    expect(slices[0]).toMatchObject({ share: 0.75, start: 0, end: 0.75, color: 'blue' });
    expect(slices[1]).toMatchObject({ start: 0.75, end: 1 });
  });

  it('gives a slice the next free color when two categories share one', () => {
    const slices = spendingSlices([item('a', 300), item('b', 200), item('c', 100)], 'Other');
    expect(new Set(slices.map((s) => s.color)).size).toBe(3);
  });

  it('groups the smallest categories under Other', () => {
    const many = Array.from({ length: 9 }, (_, i) => item(`c${i}`, (10 - i) * 100));
    const slices = spendingSlices(many, 'Other');
    expect(slices).toHaveLength(7);
    expect(slices[6]).toMatchObject({
      id: 'other',
      name: 'Other',
      cents: 400 + 300 + 200,
      color: 'other',
    });
    expect(new Set(slices.map((s) => s.color)).size).toBe(7);
  });
});

describe('trends', () => {
  it('shows the last 12 months, or since the first month that opens', () => {
    expect(trendMonths('2027-12', '2025-01')).toHaveLength(12);
    expect(trendMonths('2027-12', '2025-01')[0]).toBe('2027-01');
    expect(trendMonths('2027-02', '2026-12')).toEqual(['2026-12', '2027-01', '2027-02']);
  });

  it('gives a category’s spending and plan month by month, in dollars', () => {
    const bars = categoryTrend('food', ['2026-10', '2026-11'], summaries, [
      { id: '2026-10', plannedCents: { food: 70000 } },
    ]);
    expect(bars[0]).toMatchObject({ month: '2026-10', label: 'Oct', spent: 600, plan: 700 });
    expect(bars[1]).toMatchObject({ month: '2026-11', plan: 700 });
  });

  it('shows the first plan for months logged before any plan was saved', () => {
    const bars = categoryTrend('food', ['2026-09', '2026-10', '2026-11'], summaries, [
      { id: '2026-11', plannedCents: { food: 50000 } },
      { id: '2026-10', plannedCents: { food: 70000 } },
    ]);
    expect(bars.map((b) => b.plan)).toEqual([700, 700, 500]);
  });

  it('starts on the category with the most spent', () => {
    const categories = [
      { id: 'food', kind: 'expense' as const },
      { id: 'rent', kind: 'expense' as const },
      { id: 'pay', kind: 'income' as const },
    ];
    expect(busiestCategory(categories, ['2026-10'], summaries)).toBe('food');
    expect(busiestCategory(categories, ['2025-01'], summaries)).toBeNull();
  });
});

describe('spendingCompare', () => {
  it('says how much less or more was spent than the month before', () => {
    const before = summary({ spentCents: 80_000, debtPaidCents: 20_000 });
    expect(spendingCompare(summary({ spentCents: 88_000 }), before)).toEqual({
      kind: 'less',
      cents: 12_000,
    });
    expect(spendingCompare(summary({ spentCents: 105_000 }), before)).toEqual({
      kind: 'more',
      cents: 5_000,
    });
    // Within 1% (or $5): about the same.
    expect(spendingCompare(summary({ spentCents: 100_500 }), before)).toEqual({
      kind: 'same',
      cents: 0,
    });
  });

  it('needs something logged in both months', () => {
    expect(spendingCompare(summary({}), undefined)).toBeNull();
    expect(spendingCompare(undefined, summary({}))).toBeNull();
    expect(spendingCompare(summary({}), { ...emptySummary(), entryCount: 0 })).toBeNull();
  });
});

describe('withinPlan', () => {
  const row = (plannedCents: number, actualCents: number) => ({
    category: { id: String(plannedCents + actualCents), name: 'x', icon: 'x' },
    status: categoryStatus(plannedCents, actualCents),
  });

  it('counts planned categories at or under their plan', () => {
    expect(withinPlan([row(100, 50), row(100, 100), row(100, 150), row(0, 30)])).toEqual({
      within: 2,
      planned: 3,
    });
  });
});
