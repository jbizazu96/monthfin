import type { Category } from '@/types';

import { findCategory, nextOrder } from '../logic';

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
