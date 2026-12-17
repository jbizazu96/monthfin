import type { Account, Goal } from '@/types';

import { savingsRows } from '../logic';

const account = (id: string, type: Account['type'], opening: number): Account => ({
  id,
  name: id,
  type,
  openingBalanceCents: opening,
  openedOn: '2026-01-01',
});

describe('savingsRows', () => {
  it('lists savings accounts with balances and goals, biggest first', () => {
    const goal = { id: 'g', name: 'Trip', accountId: 'trip' } as Goal;
    const rows = savingsRows(
      [
        account('car', 'debt', 500000),
        account('trip', 'savings', 0),
        account('rainy', 'savings', 20000),
      ],
      [
        { type: 'savings_deposit', amountCents: 30000, accountId: 'trip' },
        { type: 'savings_withdrawal', amountCents: 5000, accountId: 'trip' },
      ],
      [goal],
    );
    expect(rows.map((r) => [r.account.id, r.balanceCents, r.goal?.name ?? null])).toEqual([
      ['trip', 25000, 'Trip'],
      ['rainy', 20000, null],
    ]);
  });
});
