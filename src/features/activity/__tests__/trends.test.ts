import { emptySummary } from '@/lib/money';
import type { MonthSummary, RecurringItem } from '@/types';

import {
  biggestChanges,
  extraPaydayMonths,
  keptToPlan,
  moneyLeftByMonth,
  netWorthHistory,
} from '../trends';

function month(
  byCategory: Record<string, number>,
  extra: Partial<MonthSummary> = {},
): MonthSummary {
  const spent = Object.values(byCategory).reduce((a, b) => a + b, 0);
  return { ...emptySummary(), byCategory, spentCents: spent, ...extra };
}

const categories = [
  { id: 'food', name: 'Food', kind: 'expense' as const },
  { id: 'gas', name: 'Gas', kind: 'expense' as const },
  { id: 'fun', name: 'Fun', kind: 'expense' as const },
  { id: 'tiny', name: 'Tiny', kind: 'expense' as const },
  { id: 'new', name: 'New', kind: 'expense' as const },
  { id: 'pay', name: 'Salary', kind: 'income' as const },
];

describe('biggest changes', () => {
  const summaries = {
    '2026-08': month({ food: 50000, gas: 10000, fun: 20000, tiny: 500 }),
    '2026-09': month({ food: 50000, gas: 10000, fun: 20000, tiny: 500 }),
    '2026-10': month({ food: 50000, gas: 10000, fun: 20000, tiny: 500 }),
    '2026-11': month({ food: 39000, gas: 14000, fun: 20500, tiny: 2000, new: 9000 }),
  };
  const finished = ['2026-11', '2026-08', '2026-09', '2026-10'];

  it('puts less spent first, then the biggest moves', () => {
    const changes = biggestChanges(categories, finished, summaries);
    expect(changes.map((c) => c.categoryId)).toEqual(['food', 'gas']);
    expect(changes[0]).toMatchObject({
      month: '2026-11',
      lastCents: 39000,
      usualCents: 50000,
      changeCents: -11000,
      share: -0.22,
    });
    // Fun moved $5 (too small); tiny's usual is under $20; new has no usual.
  });

  it('keeps at most 3 and needs a month before', () => {
    const many = {
      '2026-10': month({ food: 10000, gas: 10000, fun: 10000, tiny: 10000 }),
      '2026-11': month({ food: 1000, gas: 2000, fun: 3000, tiny: 4000 }),
    };
    expect(
      biggestChanges(categories, ['2026-10', '2026-11'], many).map((c) => c.categoryId),
    ).toEqual(['food', 'gas', 'fun']);
    expect(biggestChanges(categories, ['2026-11'], many)).toEqual([]);
    expect(biggestChanges(categories, [], many)).toEqual([]);
    expect(biggestChanges(categories, ['2026-10', '2026-11'], {})).toEqual([]);
  });
});

describe('net worth', () => {
  it('is savings minus debt each month', () => {
    expect(netWorthHistory([100, 200, 300], [500, 400])).toEqual([-400, -200, 300]);
  });
});

describe('3-paycheck months', () => {
  const pay = (partial: Partial<RecurringItem>): RecurringItem => ({
    id: 'pay',
    name: 'Alex’s paycheck',
    template: { type: 'income', amountCents: 200000, categoryId: 'salary', memberId: 'u' },
    frequency: 'biweekly',
    nextDate: '2027-01-01',
    remind: true,
    ...partial,
  });

  it('lists the months with an extra payday, every 2 weeks or every week', () => {
    // Every other Friday from Jan 1, 2027: 3 paydays in January and July.
    const result = extraPaydayMonths(
      [
        pay({}),
        pay({ id: 'w', name: 'Bea’s paycheck', frequency: 'weekly', nextDate: '2027-01-01' }),
        pay({ id: 'm', name: 'Monthly', frequency: 'monthly', dueDay: 1 }),
        pay({
          id: 'r',
          name: 'Rent',
          template: { type: 'expense', amountCents: 1, categoryId: 'rent', memberId: 'u' },
        }),
      ],
      '2027-01',
    );
    expect(result.map((r) => r.item.name)).toEqual(['Alex’s paycheck', 'Bea’s paycheck']);
    expect(result[0]).toMatchObject({ count: 3, months: ['2027-01', '2027-07', '2027-12'] });
    expect(result[1]!.count).toBe(5);
    expect(result[1]!.months[0]).toBe('2027-01');
  });

  it('leaves out a paycheck with no extra month in the window', () => {
    expect(extraPaydayMonths([pay({})], '2027-02', 4)).toEqual([]);
  });
});

describe('money left by month', () => {
  it('reads each month, 0 when nothing was logged', () => {
    const summaries = {
      '2026-11': month({ food: 30000 }, { incomeCents: 50000, savedCents: 5000 }),
    };
    expect(moneyLeftByMonth(['2026-10', '2026-11'], summaries)).toEqual([
      { month: '2026-10', cents: 0 },
      { month: '2026-11', cents: 15000 },
    ]);
  });
});

describe('kept to plan', () => {
  const budgets = [{ id: '2026-10', plannedCents: { food: 40000, gas: 0 } }];
  it('checks every planned category, like the Under plan win', () => {
    expect(keptToPlan('2026-11', budgets, { '2026-11': month({ food: 40000, gas: 9000 }) })).toBe(
      true,
    );
    expect(keptToPlan('2026-11', budgets, { '2026-11': month({ food: 40001 }) })).toBe(false);
    expect(keptToPlan('2026-11', budgets, {})).toBe(true);
    expect(keptToPlan('2026-09', budgets, {})).toBeNull();
  });
});
