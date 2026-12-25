import type { RecurringItem } from '@/types';

import {
  billsDueSoon,
  dateBadge,
  dueLabel,
  entryLabels,
  goalProgress,
  signedAmount,
  spentShare,
  goalsWithMoneyFirst,
  homeGoals,
} from '../logic';

const item = (over: Partial<RecurringItem>): RecurringItem => ({
  id: 'x',
  name: 'Internet',
  template: { type: 'expense', amountCents: 7500, memberId: 'u1' },
  frequency: 'monthly',
  dueDay: 18,
  nextDate: '2026-12-18',
  remind: true,
  ...over,
});

describe('billsDueSoon', () => {
  it('keeps this month’s bills, next month’s within 7 days, and late ones, soonest first, without paychecks', () => {
    const items = [
      item({
        id: 'car',
        name: 'Car loan',
        nextDate: '2026-12-23',
        template: { type: 'debt_payment', amountCents: 35000, memberId: 'u1' },
      }),
      item({ id: 'net', nextDate: '2026-12-18' }),
      item({ id: 'late', name: 'Phone', nextDate: '2026-12-10' }),
      item({ id: 'endOfMonth', name: 'Water', nextDate: '2026-12-31' }),
      item({ id: 'rent', name: 'Rent', nextDate: '2027-01-01' }),
      item({ id: 'far', name: 'Gym', nextDate: '2027-01-15' }),
      item({
        id: 'pay',
        name: 'Paycheck',
        nextDate: '2026-12-17',
        template: { type: 'income', amountCents: 200000, memberId: 'u1' },
      }),
    ];
    const ids = (today: string) => billsDueSoon(items, today).map((i) => i.id);
    // Mid-December: all of December, nothing of January yet.
    expect(ids('2026-12-16')).toEqual(['late', 'net', 'car', 'endOfMonth']);
    // 7 days before January 1: Rent joins.
    expect(ids('2026-12-25')).toEqual(['late', 'net', 'car', 'endOfMonth', 'rent']);
    // In January: every January bill shows.
    expect(ids('2027-01-02')).toEqual(['late', 'net', 'car', 'endOfMonth', 'rent', 'far']);
  });
});

describe('dueLabel', () => {
  it.each([
    ['2026-12-16', 'Due today'],
    ['2026-12-17', 'Due tomorrow'],
    ['2026-12-18', 'Due in 2 days'],
    ['2026-12-15', '1 day late'],
    ['2026-12-11', '5 days late'],
  ])('%s -> %s', (due, label) => expect(dueLabel(due, '2026-12-16')).toBe(label));
});

it('dateBadge gives the short month and day', () => {
  expect(dateBadge('2026-12-08')).toEqual({ month: 'DEC', day: '8' });
});

describe('signedAmount', () => {
  it('shows money in as positive and money out as negative', () => {
    expect(signedAmount({ type: 'income', amountCents: 100 })).toBe(100);
    expect(signedAmount({ type: 'savings_withdrawal', amountCents: 100 })).toBe(100);
    expect(signedAmount({ type: 'new_debt', amountCents: 100 })).toBe(100);
    expect(signedAmount({ type: 'expense', amountCents: 100 })).toBe(-100);
    expect(signedAmount({ type: 'debt_payment', amountCents: 100 })).toBe(-100);
    expect(signedAmount({ type: 'savings_deposit', amountCents: 100 })).toBe(-100);
    expect(signedAmount({ type: 'adjustment', amountCents: -100 })).toBe(-100);
  });
});

describe('entryLabels', () => {
  const names = {
    categories: { food: { name: 'Food' } },
    accounts: { car: { name: 'Car loan' } },
    members: { u1: { name: 'Maria' } },
  };
  it('uses the note as the title, with category and person below', () => {
    expect(
      entryLabels(
        { type: 'expense', note: 'Groceries', categoryId: 'food', memberId: 'u1' },
        names,
      ),
    ).toEqual({ title: 'Groceries', subtitle: 'Food · Maria' });
  });
  it('without a note, the category is the title', () => {
    expect(entryLabels({ type: 'expense', categoryId: 'food', memberId: 'u1' }, names)).toEqual({
      title: 'Food',
      subtitle: 'Maria',
    });
  });
  it('falls back to the account, then the kind of entry', () => {
    expect(entryLabels({ type: 'debt_payment', accountId: 'car', memberId: 'zz' }, names)).toEqual({
      title: 'Car loan',
      subtitle: 'Debt payment',
    });
    expect(entryLabels({ type: 'savings_deposit', note: ' ', memberId: 'u1' }, names)).toEqual({
      title: 'Savings',
      subtitle: 'Maria',
    });
    expect(entryLabels({ type: 'income', note: 'Bonus', memberId: 'zz' }, names)).toEqual({
      title: 'Bonus',
      subtitle: 'Income',
    });
  });
});

describe('spentShare', () => {
  it('is spending over income, kept between 0 and 1', () => {
    expect(spentShare(100000, 25000)).toBe(0.25);
    expect(spentShare(100000, 250000)).toBe(1);
    expect(spentShare(0, 0)).toBe(0);
    expect(spentShare(0, 500)).toBe(1);
  });
});

describe('goalProgress', () => {
  const accounts = [
    { id: 'fund', openingBalanceCents: 0 },
    { id: 'car', openingBalanceCents: 1000000 },
  ];
  const entries = [
    { type: 'savings_deposit' as const, amountCents: 240000, accountId: 'fund' },
    { type: 'debt_payment' as const, amountCents: 250000, accountId: 'car' },
  ];

  it('counts the savings balance toward a savings goal', () => {
    expect(
      goalProgress({ type: 'save', targetCents: 500000, accountId: 'fund' }, accounts, entries),
    ).toEqual({
      doneCents: 240000,
      targetCents: 500000,
      share: 0.48,
    });
  });
  it('counts what is paid toward a pay-off goal', () => {
    expect(
      goalProgress({ type: 'pay_off', targetCents: 1000000, accountId: 'car' }, accounts, entries)
        .doneCents,
    ).toBe(250000);
  });
  it('is $0 without an account, and never more than the target or below zero', () => {
    expect(goalProgress({ type: 'save', targetCents: 500000 }, accounts, entries).share).toBe(0);
    expect(
      goalProgress({ type: 'save', targetCents: 100000, accountId: 'fund' }, accounts, entries)
        .share,
    ).toBe(1);
    expect(
      goalProgress({ type: 'pay_off', targetCents: 500000, accountId: 'car' }, accounts, entries)
        .doneCents,
    ).toBe(0);
    expect(goalProgress({ type: 'save', targetCents: 0 }, [], []).share).toBe(0);
  });
});

describe('goalsWithMoneyFirst', () => {
  it('puts goals with money in them first, keeping each group in order', () => {
    const row = (id: string, doneCents: number) => ({ id, status: { doneCents } });
    expect(
      goalsWithMoneyFirst([row('a', 0), row('b', 500), row('c', 0), row('d', 100)]).map(
        (r) => r.id,
      ),
    ).toEqual(['b', 'd', 'a', 'c']);
  });
});

describe('homeGoals', () => {
  const row = (id: string, doneCents: number, covered?: boolean) => ({
    id,
    status: { doneCents, progress: covered === undefined ? undefined : { covered } },
  });

  it('leaves out goals whose amount for this month is in', () => {
    const result = homeGoals([row('a', 0, false), row('b', 500, true), row('c', 100)]);
    expect(result.shown.map((r) => r.id)).toEqual(['c', 'a']);
    expect(result.allCovered).toBe(false);
  });

  it('says when every goal is covered, and not when there are none', () => {
    expect(homeGoals([row('a', 10, true), row('b', 20, true)])).toEqual({
      shown: [],
      allCovered: true,
    });
    expect(homeGoals([]).allCovered).toBe(false);
  });

  it('leaves out goals that start later, without calling them covered', () => {
    const later = {
      id: 'l',
      status: { doneCents: 0, progress: { covered: false, notStarted: true } },
    };
    expect(homeGoals([later])).toEqual({ shown: [], allCovered: false });
    expect(homeGoals([later, row('a', 10, true)]).allCovered).toBe(true);
  });
});
