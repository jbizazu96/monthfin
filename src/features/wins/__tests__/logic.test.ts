import { emptySummary } from '@/lib/money';
import type { Account, Goal, MonthSummary } from '@/types';

import {
  earnedWins,
  lockedWins,
  longestRun,
  newWins,
  nextStreakGoal,
  sortByEarned,
  type WinsInput,
} from '../logic';

const account = (id: string, type: Account['type'], opening: number): Account => ({
  id,
  name: id,
  type,
  openingBalanceCents: opening,
  openedOn: '2026-01-01',
});

const month = (left: number, byCategory: Record<string, number> = {}): MonthSummary => ({
  ...emptySummary(),
  incomeCents: 500000,
  spentCents: 500000 - left,
  byCategory,
  entryCount: 3,
});

const base: WinsInput = {
  bestStreak: 0,
  checkins: [],
  accounts: [],
  entries: [],
  goals: [],
  months: {},
  budgets: [],
  currentMonth: '2026-12',
};

const ids = (input: Partial<WinsInput>) => earnedWins({ ...base, ...input }).map((w) => w.id);

describe('wins', () => {
  it('gives streak and check-in badges', () => {
    expect(ids({ bestStreak: 30 })).toEqual(['streak-7', 'streak-30']);
    expect(longestRun(['2026-08', '2026-09', '2026-11', '2026-10', '2026-06'])).toBe(4);
    expect(ids({ checkins: ['2026-09', '2026-10', '2026-11'] })).toEqual([
      'checkin-1',
      'checkin-3',
    ]);
  });

  it('gives debt badges when balances reach $0', () => {
    const car = account('car', 'debt', 500000);
    const visa = account('visa', 'credit_card', 20000);
    const paidVisa = [{ type: 'debt_payment' as const, amountCents: 20000, accountId: 'visa' }];
    expect(ids({ accounts: [car, visa], entries: paidVisa })).toEqual(['debt-first', 'cards-paid']);
    const paidAll = [
      ...paidVisa,
      { type: 'debt_payment' as const, amountCents: 500000, accountId: 'car' },
    ];
    expect(ids({ accounts: [car, visa], entries: paidAll })).toEqual([
      'debt-first',
      'cards-paid',
      'debt-free',
    ]);
    expect(ids({ accounts: [car] })).toEqual([]);
  });

  it('gives goal steps and goal reached', () => {
    const fund = account('fund', 'savings', 0);
    const goal = {
      id: 'g',
      name: 'Fund',
      type: 'save',
      targetCents: 100000,
      targetDate: '2027-06',
      accountId: 'fund',
    } as Goal;
    const deposit = (cents: number) => [
      { type: 'savings_deposit' as const, amountCents: cents, accountId: 'fund' },
    ];
    expect(ids({ accounts: [fund], goals: [goal], entries: deposit(20000) })).toEqual([]);
    expect(ids({ accounts: [fund], goals: [goal], entries: deposit(55000) })).toEqual([
      'goal-g-50',
    ]);
    expect(ids({ accounts: [fund], goals: [goal], entries: deposit(100000) })).toEqual([
      'goal-g-100',
    ]);
  });

  it('finds the best month and months under plan, only once two have finished', () => {
    const months = {
      '2026-10': month(30000, { food: 40000 }),
      '2026-11': month(60000, { food: 52000 }),
      '2026-12': month(90000),
    };
    const budgets = [{ id: '2026-10', plannedCents: { food: 50000 } }];
    expect(ids({ months, budgets })).toEqual(['best-month-2026-11', 'under-plan-2026-10']);
    expect(ids({ months: { '2026-11': month(60000) } })).toEqual([]);
  });

  it('lists what is still to win for this household', () => {
    const locked = lockedWins(
      { ...base, accounts: [account('visa', 'credit_card', 100)], goals: [{} as Goal] },
      new Set(['streak-7']),
    ).map((w) => w.id);
    expect(locked).toEqual([
      'streak-30',
      'streak-100',
      'checkin-1',
      'checkin-3',
      'debt-first',
      'cards-paid',
      'debt-free',
      'goal-step',
      'under-plan',
      'best-month',
    ]);
  });

  it('celebrates new badges once, but not on the first run', () => {
    const wins = earnedWins({ ...base, bestStreak: 7 });
    expect(newWins(wins, null, '2026-12-17')).toEqual({
      fresh: [],
      earned: { 'streak-7': '2026-12-17' },
    });
    const later = earnedWins({ ...base, bestStreak: 30 });
    const step = newWins(later, { 'streak-7': '2026-12-17' }, '2026-12-20');
    expect(step.fresh.map((w) => w.id)).toEqual(['streak-30']);
    expect(sortByEarned(later, step.earned).map((w) => w.id)).toEqual(['streak-30', 'streak-7']);
  });
});

describe('nextStreakGoal', () => {
  it('points to the next streak win', () => {
    expect(nextStreakGoal(0)).toEqual({ target: 7, left: 7, share: 0 });
    expect(nextStreakGoal(3)).toEqual({ target: 7, left: 4, share: 3 / 7 });
    expect(nextStreakGoal(7)).toEqual({ target: 30, left: 23, share: 7 / 30 });
  });
  it('is null past the last one', () => {
    expect(nextStreakGoal(100)).toBeNull();
    expect(nextStreakGoal(140)).toBeNull();
  });
});
