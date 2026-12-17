import { dateChipLabel, entryTypeFor, visibleChoices, type Choice } from '../logic';

const c = (id: string, quick = true): Choice => ({ id, label: id, quick });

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
