import type { Entry } from '@/types';

import { groupByDay } from '../logic';

const entry = (id: string, date: string, created: number | null): Entry => ({
  id,
  type: 'expense',
  amountCents: 100,
  date,
  month: date.slice(0, 7),
  memberId: 'u',
  createdAt: created === null ? null : new Date(created),
  updatedAt: null,
});

describe('groupByDay', () => {
  it('groups by day, newest first', () => {
    const groups = groupByDay([
      entry('a', '2026-12-01', 1),
      entry('b', '2026-12-16', 1),
      entry('c', '2026-12-16', 5),
      entry('d', '2026-12-16', null),
    ]);
    expect(groups.map((g) => [g.date, g.entries.map((e) => e.id)])).toEqual([
      ['2026-12-16', ['c', 'b', 'd']],
      ['2026-12-01', ['a']],
    ]);
    expect(groupByDay([])).toEqual([]);
  });
});
