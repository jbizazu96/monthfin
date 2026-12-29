import type { EntryType } from '@/types';

import {
  addDeltas,
  carried,
  moneyAvailable,
  emptyMonthDelta,
  emptySummary,
  entryDelta,
  income,
  moneyLeft,
  monthDeltasForChange,
  savingsRate,
  spending,
  summarizeEntries,
  type SummaryEntry,
} from '../summary';

const entry = (
  type: EntryType,
  amountCents: number,
  extra: Partial<SummaryEntry> = {},
): SummaryEntry => ({
  type,
  amountCents,
  month: '2026-11',
  ...extra,
});

describe('entryDelta', () => {
  it('counts income and expenses, with categories', () => {
    expect(entryDelta(entry('income', 260000, { categoryId: 'pay' }))).toMatchObject({
      incomeCents: 260000,
      byCategory: { pay: 260000 },
      entryCount: 1,
    });
    expect(entryDelta(entry('expense', 8640, { categoryId: 'food' }))).toMatchObject({
      spentCents: 8640,
      byCategory: { food: 8640 },
    });
  });

  it('keeps debt payments, savings and new debt in their own buckets', () => {
    expect(entryDelta(entry('debt_payment', 35000)).debtPaidCents).toBe(35000);
    expect(entryDelta(entry('savings_deposit', 20000)).savedCents).toBe(20000);
    expect(entryDelta(entry('savings_withdrawal', 5000)).savedCents).toBe(-5000);
    const loan = entryDelta(entry('new_debt', 900000));
    expect(loan.newDebtCents).toBe(900000);
    expect(loan.incomeCents).toBe(0); // a loan is not income
  });

  it('ignores adjustments for the month (they only change balances)', () => {
    expect(entryDelta(entry('adjustment', 1000))).toEqual({ ...emptyMonthDelta(), entryCount: 1 });
  });

  it('does not put debt payments in a category', () => {
    expect(entryDelta(entry('debt_payment', 35000, { categoryId: 'car' })).byCategory).toEqual({});
  });

  it('subtracts when removing', () => {
    expect(entryDelta(entry('expense', 8640, { categoryId: 'food' }), -1)).toMatchObject({
      spentCents: -8640,
      byCategory: { food: -8640 },
      entryCount: -1,
    });
  });
});

describe('addDeltas', () => {
  it('adds every field and merges categories', () => {
    const a = entryDelta(entry('expense', 100, { categoryId: 'food' }));
    const b = entryDelta(entry('expense', 50, { categoryId: 'food' }));
    const c = entryDelta(entry('expense', 25, { categoryId: 'car' }));
    expect(addDeltas(addDeltas(a, b), c)).toMatchObject({
      spentCents: 175,
      byCategory: { food: 150, car: 25 },
      entryCount: 3,
    });
  });
});

describe('monthDeltasForChange', () => {
  const groceries = entry('expense', 8640, { categoryId: 'food', month: '2026-12' });

  it('adds on create', () => {
    expect(monthDeltasForChange(null, groceries)).toEqual({ '2026-12': entryDelta(groceries) });
  });

  it('subtracts on delete', () => {
    expect(monthDeltasForChange(groceries, null)).toEqual({ '2026-12': entryDelta(groceries, -1) });
  });

  it('subtracts old and adds new on an edit in the same month', () => {
    const fixed = { ...groceries, amountCents: 9000, categoryId: 'eating_out' };
    expect(monthDeltasForChange(groceries, fixed)).toEqual({
      '2026-12': {
        ...emptyMonthDelta(),
        spentCents: 360,
        byCategory: { food: -8640, eating_out: 9000 },
      },
    });
  });

  it('touches both months when the month changes', () => {
    const moved = { ...groceries, month: '2026-11' };
    const result = monthDeltasForChange(groceries, moved);
    expect(result['2026-12']).toMatchObject({ spentCents: -8640, entryCount: -1 });
    expect(result['2026-11']).toMatchObject({ spentCents: 8640, entryCount: 1 });
  });

  it('returns nothing when there is nothing to change', () => {
    expect(monthDeltasForChange(null, null)).toEqual({});
  });
});

describe('month math', () => {
  // November 2026 from the family budget: 4 paychecks, expenses, a debt payment, savings.
  const november = summarizeEntries([
    entry('income', 150865),
    entry('income', 265250),
    entry('income', 146734),
    entry('income', 269748),
    entry('expense', 512315, { categoryId: 'misc' }),
    entry('debt_payment', 128191),
    entry('savings_deposit', 20000),
    entry('savings_withdrawal', 5000),
    entry('new_debt', 50000),
  ]);

  it('sums income', () => {
    expect(income(november)).toBe(832597);
  });

  it('counts debt payments as spending', () => {
    expect(spending(november)).toBe(512315 + 128191);
  });

  it('takes savings out of money left, but not new debt', () => {
    // 832597 - 640506 - (20000 - 5000)
    expect(moneyLeft(november)).toBe(177091);
  });

  it('computes the savings rate and guards divide by zero', () => {
    expect(savingsRate(november)).toBeCloseTo((832597 - 640506) / 832597);
    expect(savingsRate(emptySummary())).toBeNull();
  });
});

describe('money carried over', () => {
  const december = summarizeEntries([
    entry('carry_over', 30000, { month: '2026-12' }),
    entry('income', 200000, { month: '2026-12' }),
    entry('expense', 50000, { month: '2026-12' }),
  ]);

  it('is never income, and adds to what is still there', () => {
    expect(income(december)).toBe(200000);
    expect(carried(december)).toBe(30000);
    // The month's own result leaves it out (trends and the year in review never count it twice).
    expect(moneyLeft(december)).toBe(150000);
    expect(moneyAvailable(december)).toBe(180000);
  });

  it('comes off its month when deleted', () => {
    const deltas = monthDeltasForChange(entry('carry_over', 30000), null);
    expect(deltas['2026-11']).toMatchObject({ carriedCents: -30000, incomeCents: 0 });
  });

  it('reads as zero on month docs from before it existed', () => {
    const { carriedCents: _gone, ...old } = emptySummary();
    expect(carried(old)).toBe(0);
  });
});
