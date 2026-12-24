import {
  needsNote,
  OTHER_INCOME_ICON,
  budgetImpact,
  categoryTiles,
  dateChipLabel,
  debtImpact,
  entryTypeFor,
  savingsImpact,
  visibleChoices,
  type Choice,
} from '../logic';

const c = (id: string, quick = true): Choice => ({ id, label: id, quick });

describe('needsNote', () => {
  it('needs a note on every expense', () => {
    expect(needsNote('expense', undefined)).toBe(true);
  });
  it('needs a note on income in Other income only', () => {
    const other = { kind: 'income' as const, icon: OTHER_INCOME_ICON, name: 'Bonus' };
    expect(needsNote('income', other)).toBe(true);
    expect(needsNote('income', { kind: 'income', icon: 'banknote', name: 'Autres revenus' })).toBe(
      true,
    );
    expect(needsNote('income', { kind: 'income', icon: 'briefcase', name: 'Paycheck' })).toBe(
      false,
    );
    expect(needsNote('income', undefined)).toBe(false);
  });
  it('never needs one for debt or savings', () => {
    expect(
      needsNote('debt_payment', { kind: 'income', icon: OTHER_INCOME_ICON, name: 'Other income' }),
    ).toBe(false);
    expect(needsNote('savings_deposit', undefined)).toBe(false);
  });
});

describe('entryTypeFor', () => {
  it('maps tabs and directions to entry types', () => {
    expect(entryTypeFor('expense', null)).toBe('expense');
    expect(entryTypeFor('income', 'new_debt')).toBe('income');
    expect(entryTypeFor('debt', null)).toBe('debt_payment');
    expect(entryTypeFor('debt', 'new_debt')).toBe('new_debt');
    expect(entryTypeFor('savings', null)).toBe('savings_deposit');
    expect(entryTypeFor('savings', 'savings_withdrawal')).toBe('savings_withdrawal');
  });
});

describe('visibleChoices', () => {
  const list = [c('rent', false), c('food'), c('bills', false), c('car'), c('eat'), c('misc')];

  it('shows everything when it fits in one row', () => {
    expect(visibleChoices(list.slice(0, 4), undefined, false)).toEqual({
      shown: list.slice(0, 4),
      hasMore: false,
    });
  });
  it('shows three quick ones first, then More', () => {
    const result = visibleChoices(list, 'food', false);
    expect(result.shown.map((x) => x.id)).toEqual(['food', 'car', 'eat']);
    expect(result.hasMore).toBe(true);
  });
  it('keeps the selected one visible', () => {
    expect(visibleChoices(list, 'rent', false).shown.map((x) => x.id)).toEqual([
      'food',
      'car',
      'rent',
    ]);
  });
  it('shows all when asked', () => {
    expect(visibleChoices(list, 'food', true)).toEqual({ shown: list, hasMore: false });
  });
});

describe('dateChipLabel', () => {
  it('names today and yesterday, then the date', () => {
    expect(dateChipLabel('2026-12-16', '2026-12-16')).toBe('Today');
    expect(dateChipLabel('2026-12-15', '2026-12-16')).toBe('Yesterday');
    expect(dateChipLabel('2026-12-14', '2026-12-16')).toBe('Mon Dec 14');
  });
});

describe('budgetImpact', () => {
  it('adds the typed amount to what was spent and compares it to the plan', () => {
    expect(budgetImpact(2800, 40000, 5000)).toEqual({
      afterCents: 7800,
      planCents: 40000,
      leftCents: 32200,
      share: 0.195,
    });
  });
  it('goes below zero when it passes the plan', () => {
    expect(budgetImpact(38000, 40000, 5000).leftCents).toBe(-3000);
  });
  it('has no left or share without a plan', () => {
    expect(budgetImpact(1000, 0, 500)).toEqual({
      afterCents: 1500,
      planCents: null,
      leftCents: null,
      share: null,
    });
  });
});

describe('debtImpact', () => {
  const car = { id: 'car', type: 'debt' as const, openingBalanceCents: 100000 };
  const paid = [{ type: 'debt_payment' as const, amountCents: 20000, accountId: 'car' }];
  it('lowers what is left and raises the share paid off for a payment', () => {
    expect(debtImpact(car, paid, 'debt_payment', 30000)).toEqual({ leftCents: 50000, share: 0.5 });
  });
  it('raises what is left when borrowing more', () => {
    expect(debtImpact(car, paid, 'new_debt', 20000).leftCents).toBe(100000);
  });
  it('shows the balance as it is with no amount', () => {
    const now = debtImpact(car, paid, 'debt_payment', 0);
    expect(now.leftCents).toBe(80000);
    expect(now.share).toBeCloseTo(0.2);
  });
  it('never goes below zero', () => {
    expect(debtImpact(car, paid, 'debt_payment', 500000).leftCents).toBe(0);
  });
});

describe('savingsImpact', () => {
  const trip = { id: 'trip', type: 'savings' as const, openingBalanceCents: 10000 };
  const put = [{ type: 'savings_deposit' as const, amountCents: 30000, accountId: 'trip' }];
  it('adds a deposit', () => {
    expect(savingsImpact(trip, put, 'savings_deposit', 5000)).toBe(45000);
  });
  it('takes out a withdrawal, never below zero', () => {
    expect(savingsImpact(trip, put, 'savings_withdrawal', 5000)).toBe(35000);
    expect(savingsImpact(trip, put, 'savings_withdrawal', 99999)).toBe(0);
  });
  it('starts from zero for a goal without an account', () => {
    expect(savingsImpact(undefined, put, 'savings_deposit', 5000)).toBe(5000);
  });
});

describe('categoryTiles', () => {
  const many = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'].map((id) => c(id, id !== 'b'));
  it('shows all of a short list', () => {
    expect(categoryTiles(many.slice(0, 3), undefined).map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });
  it('shows 7, quick ones first, keeping the picked one', () => {
    expect(categoryTiles(many, undefined).map((x) => x.id)).toEqual([
      'a',
      'c',
      'd',
      'e',
      'f',
      'g',
      'h',
    ]);
    expect(categoryTiles(many, 'b').map((x) => x.id)).toEqual(['a', 'c', 'd', 'e', 'f', 'g', 'b']);
  });
});
