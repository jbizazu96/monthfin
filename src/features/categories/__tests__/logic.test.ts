import type { Category } from '@/types';

import { movePlan } from '@/lib/money';

import { findCategory, moveTargets, nextOrder } from '../logic';

const cat = (id: string, name: string, kind: Category['kind'], order: number): Category => ({
  id,
  name,
  kind,
  icon: 'circle',
  order,
  quick: false,
  archived: false,
});

describe('categories', () => {
  const list = [cat('a', 'Rent', 'expense', 3), cat('b', 'Paycheck', 'income', 0)];

  it('finds a same-name category of the same kind', () => {
    expect(findCategory(list, 'expense', '  rent ')?.id).toBe('a');
    expect(findCategory(list, 'income', 'Rent')).toBeUndefined();
  });

  it('puts new ones last', () => {
    expect(nextOrder(list)).toBe(4);
    expect(nextOrder([])).toBe(0);
  });
});

describe('deleting a category', () => {
  it('moves its plan onto the category picked, or drops it', () => {
    expect(movePlan({ bills: 50000, food: 40000, car: 10000 }, 'bills', 'food')).toEqual({
      food: 90000,
      car: 10000,
    });
    expect(movePlan({ bills: 50000 }, 'bills', 'utilities')).toEqual({ utilities: 50000 });
    expect(movePlan({ bills: 50000, food: 40000 }, 'bills', null)).toEqual({ food: 40000 });
    expect(movePlan({ food: 40000 }, 'bills', 'food')).toEqual({ food: 40000 });
    expect(movePlan<number | null>({ bills: null, food: 1 }, 'bills', 'food')).toEqual({
      food: 1,
    });
  });

  it('offers the other active categories of the same kind', () => {
    const rows = [
      { id: 'a', kind: 'expense' as const },
      { id: 'b', kind: 'expense' as const },
      { id: 'pay', kind: 'income' as const },
    ];
    expect(moveTargets(rows, rows[0]!).map((r) => r.id)).toEqual(['b']);
    expect(moveTargets(rows, rows[2]!)).toEqual([]);
  });
});
