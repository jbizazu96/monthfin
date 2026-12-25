import type { Account, Entry, Goal, MonthSummary, RecurringItem } from '@/types';

import {
  afterDepositLine,
  depositChoices,
  goalRemoval,
  goalStatus,
  orphanSavings,
  replanChoices,
  goalNeed,
  monthlyChange,
  afterAddLine,
  goalsMissingPlan,
  reachedLine,
  suggestedDeposit,
  totalSaved,
  weeksOfSpending,
} from '../logic';

const fund: Account = {
  id: 'fund',
  name: 'Emergency fund',
  type: 'savings',
  openingBalanceCents: 0,
  openedOn: '2026-10-01',
};
const car: Account = {
  id: 'car',
  name: 'Car loan',
  type: 'debt',
  openingBalanceCents: 120000,
  openedOn: '2026-10-01',
  minPaymentCents: 10000,
};
const save: Goal = {
  id: 'g1',
  name: 'Emergency fund',
  type: 'save',
  targetCents: 120000,
  targetDate: '2027-12',
  accountId: 'fund',
  monthlyCents: 10000,
};
const payOff: Goal = {
  id: 'g2',
  name: 'Pay off car loan',
  type: 'pay_off',
  targetCents: 120000,
  targetDate: '2028-01',
  accountId: 'car',
};

type Dated = Pick<Entry, 'type' | 'amountCents' | 'accountId' | 'date'>;
const deposit = (amountCents: number, date: string): Dated => ({
  type: 'savings_deposit',
  amountCents,
  accountId: 'fund',
  date,
});

describe('savings goal status', () => {
  it('is on track when the plan covers the pace', () => {
    const s = goalStatus(save, [fund], [deposit(20000, '2026-11-02')], [], '2026-12');
    expect(s).toMatchObject({
      doneCents: 20000,
      share: 20000 / 120000,
      reached: false,
      onTrack: true,
      paceCents: Math.ceil(100000 / 12),
      plannedCents: 10000,
      thisMonthCents: 0,
      kindLabel: 'Save · by Dec 2027',
      // The line shows what's still needed a month ($1,000 over 12 months), like the goal page.
      line: 'On track · $84 a month',
    });
  });

  it('is behind when the pace is more than the plan, and steady within the month', () => {
    const s = goalStatus(
      { ...save, targetDate: '2027-06' },
      [fund],
      [deposit(5000, '2026-12-03')],
      [],
      '2026-12',
    );
    expect(s.paceCents).toBe(20000);
    expect(s.thisMonthCents).toBe(5000);
    expect(s.onTrack).toBe(false);
    expect(s.line).toBe('Behind · add $100 more a month to catch up');
  });

  it('uses the pace as the plan for goals without one, and handles no account', () => {
    const s = goalStatus(
      { ...save, monthlyCents: undefined, accountId: undefined },
      [],
      [],
      [],
      '2026-12',
    );
    expect(s.plannedCents).toBe(10000);
    expect(s.doneCents).toBe(0);
    expect(s.onTrack).toBe(true);
  });

  it('says when it is reached', () => {
    const s = goalStatus(save, [fund], [deposit(130000, '2026-12-01')], [], '2026-12');
    expect(s).toMatchObject({ reached: true, share: 1, doneCents: 120000, line: 'Goal reached!' });
  });

  it('counts a $0 target as done', () => {
    expect(goalStatus({ ...save, targetCents: 0 }, [fund], [], [], '2026-12').share).toBe(1);
  });
});

describe('pay-off goal status', () => {
  const pay = (amountCents: number): Dated => ({
    type: 'debt_payment',
    amountCents,
    accountId: 'car',
    date: '2026-11-01',
  });

  it('is on track when the debt-free month is by the target', () => {
    const s = goalStatus(payOff, [car], [pay(20000)], [], '2026-12');
    expect(s).toMatchObject({
      doneCents: 20000,
      onTrack: true,
      kindLabel: 'Debt · Oct 2027',
      line: 'On track · $100 a month',
      plannedCents: 10000,
    });
  });

  it('uses the repeating payment and says when it is behind', () => {
    const slow: RecurringItem = {
      id: 'r',
      name: 'Car loan',
      template: { type: 'debt_payment', amountCents: 5000, accountId: 'car', memberId: 'u' },
      frequency: 'monthly',
      nextDate: '2026-12-27',
      remind: true,
    };
    const s = goalStatus({ ...payOff, targetDate: '2027-06' }, [car], [], [slow], '2026-12');
    expect(s.line).toBe('Behind · paid off Dec 2028 at this pace');
  });

  it('handles no payment, no account, paid off and a $0 target', () => {
    expect(
      goalStatus(payOff, [{ ...car, minPaymentCents: undefined }], [], [], '2026-12').line,
    ).toBe('Add a monthly payment to see your pace');
    const gone = goalStatus({ ...payOff, accountId: 'x' }, [car], [], [], '2026-12');
    expect(gone.doneCents).toBe(0);
    expect(gone.kindLabel).toBe('Debt · Jan 2028');
    expect(goalStatus(payOff, [car], [pay(120000)], [], '2026-12')).toMatchObject({
      reached: true,
      line: 'Paid off!',
    });
    expect(goalStatus({ ...payOff, targetCents: 0 }, [car], [], [], '2026-12').share).toBe(1);
  });
});

describe('adding to a goal', () => {
  const base = goalStatus(save, [fund], [], [], '2026-12');

  it('suggests what is left for this month, or the plan once it is in', () => {
    expect(suggestedDeposit(base)).toBe(10000);
    expect(suggestedDeposit({ ...base, thisMonthCents: 4000 })).toBe(6000);
    expect(suggestedDeposit({ ...base, thisMonthCents: 12000 })).toBe(10000);
  });

  it('offers two ways on after the saved amount changes', () => {
    const goal = { targetCents: 400000, targetDate: '2027-12' as const };
    // $4,000 by Dec 2027 at $200 a month, now down to $1,500: $2,500 left over 12 months.
    expect(replanChoices(goal, 150000, 20000, '2026-12')).toEqual({
      keepDate: { monthlyCents: 20900 },
      keepMonthly: { month: '2028-01' },
    });
    // Up to $2,500: less a month, or done sooner.
    expect(replanChoices(goal, 250000, 20000, '2026-12')).toEqual({
      keepDate: { monthlyCents: 12500 },
      keepMonthly: { month: '2027-08' },
    });
    // Nothing to choose: reached, no monthly amount, or the same either way.
    expect(replanChoices(goal, 400000, 20000, '2026-12')).toBeNull();
    expect(replanChoices(goal, 150000, 0, '2026-12')).toBeNull();
    expect(replanChoices(goal, 160000, 20000, '2026-12')).toBeNull();
  });

  it('evens out a typed monthly amount', () => {
    const goal = { targetCents: 1000000 };
    // $6,370 left at $1,000 a month: 7 months, so $910 a month by Jul 2027.
    expect(monthlyChange(goal, 363000, 100000, '2026-12')).toEqual({
      month: '2027-07',
      months: 7,
      monthlyCents: 91000,
    });
    expect(monthlyChange(goal, 363000, 0, '2026-12')).toBeNull();
    expect(monthlyChange(goal, 1000000, 100000, '2026-12')).toBeNull();
    // A tiny amount takes years; the page refuses past GOAL_MAX_MONTHS.
    expect(monthlyChange(goal, 0, 1000, '2026-12')?.months).toBe(1000);
  });

  it('needs one amount a month, through the goal month', () => {
    // Josue's example: $10,000 by Sep 2027 with $3,630 saved in Dec 2026: $6,370 over 9 months.
    const goal = { targetCents: 1000000, targetDate: '2027-09' as const };
    expect(goalNeed(goal, 363000, '2026-12')).toEqual({ monthsLeft: 9, monthlyCents: 70800 });
    expect(goalNeed(goal, 1000000, '2026-12').monthlyCents).toBe(0);
    // Past its month: all of it now.
    expect(goalNeed(goal, 900000, '2027-10')).toEqual({ monthsLeft: 1, monthlyCents: 100000 });
    expect(afterAddLine(goal, 433800, '2026-12')).toBe('Then $630 a month until Sep 2027');
    expect(afterAddLine(goal, 1000000, '2026-12')).toBe(afterAddLine(goal, 1200000, '2026-12'));
  });

  it('offers amounts around the suggestion, smaller when less is left', () => {
    expect(depositChoices(41700)).toEqual([31000, 41700, 52000]);
    expect(depositChoices(25000)).toEqual([19000, 25000, 31000]);
    // Tiny suggestions don't repeat: at least $10 each.
    expect(depositChoices(1000)).toEqual([1000]);
    expect(depositChoices(0)).toEqual([10000, 50000]);
  });

  it('describes where it lands', () => {
    expect(afterDepositLine(save, 60000, 10000, '2026-12')).toBe(
      '50% there · on track for Jun 2027',
    );
    expect(afterDepositLine(save, 10000, 5000, '2026-12')).toBe(
      '8% there · at this pace, Oct 2028',
    );
    expect(afterDepositLine(save, 10000, 0, '2026-12')).toBe('8% there');
    expect(afterDepositLine(save, 120000, 0, '2026-12')).toBe('That reaches your goal!');
  });
});

describe('goal reached', () => {
  it('says how early', () => {
    expect(reachedLine('2027-02', '2026-12')).toBe('You did it 2 months early.');
    expect(reachedLine('2027-01', '2026-12')).toBe('You did it a month early.');
    expect(reachedLine('2026-12', '2026-12')).toBe('You did it right on time.');
    expect(reachedLine('2026-10', '2026-12')).toBe('You did it!');
  });

  it('turns savings into weeks of usual spending', () => {
    const month = (spentCents: number, debtPaidCents = 0, entryCount = 3): MonthSummary => ({
      incomeCents: 0,
      spentCents,
      savedCents: 0,
      debtPaidCents,
      newDebtCents: 0,
      byCategory: {},
      entryCount,
    });
    const months = {
      '2026-09': month(100000),
      '2026-10': month(300000, 100000),
      '2026-11': month(400000),
      '2026-12': month(999999),
      '2026-08': month(0, 0, 0),
    };
    // Sep–Nov average $3,000 a month ≈ $692 a week: $5,000 is about 7 weeks.
    expect(weeksOfSpending(500000, months, '2026-12')).toBe(7);
    expect(weeksOfSpending(500000, { '2026-12': month(433333) }, '2026-12')).toBe(5);
    expect(weeksOfSpending(500000, {}, '2026-12')).toBeNull();
    expect(weeksOfSpending(100, { '2026-12': month(433333) }, '2026-12')).toBeNull();
    expect(weeksOfSpending(100, { '2026-11': month(0) }, '2026-12')).toBeNull();
  });

  it('adds up savings goals only', () => {
    const s = goalStatus(save, [fund], [deposit(30000, '2026-11-01')], [], '2026-12');
    const p = goalStatus(payOff, [car], [], [], '2026-12');
    expect(
      totalSaved([
        { goal: save, status: s },
        { goal: payOff, status: { ...p, doneCents: 999 } },
      ]),
    ).toBe(30000);
  });
});

describe('goals saved without a monthly plan', () => {
  it('gets this month’s pace as its plan, for savings goals only', () => {
    const old = { ...save, id: 'old', monthlyCents: undefined };
    expect(goalsMissingPlan([save, old, payOff], [fund], [], '2026-12')).toEqual([
      { id: 'old', monthlyCents: 10000 },
    ]);
  });
});

describe('deleting a goal', () => {
  const repeat = {
    id: 'r1',
    template: { type: 'savings_deposit', accountId: 'fund' },
  } as RecurringItem;
  const other = { id: 'r2', template: { type: 'debt_payment', accountId: 'car' } } as RecurringItem;
  const saved = [deposit(20000, '2026-11-02')];

  it('takes a savings goal’s account and repeating deposits with it', () => {
    expect(goalRemoval(save, [save, payOff], [fund, car], saved, [repeat, other])).toEqual({
      accountId: 'fund',
      recurringIds: ['r1'],
      savedCents: 20000,
    });
  });

  it('keeps the debt of a pay-off goal, and an account another goal uses', () => {
    const none = { accountId: null, recurringIds: [], savedCents: 0 };
    expect(goalRemoval(payOff, [save, payOff], [fund, car], [], [other])).toEqual(none);
    const twin = { ...save, id: 'g3' };
    expect(goalRemoval(save, [save, twin], [fund], saved, [repeat])).toEqual(none);
    expect(goalRemoval({ ...save, accountId: undefined }, [save], [fund], [], [])).toEqual(none);
  });

  it('finds savings accounts left without a goal', () => {
    const gone: Account = { ...fund, id: 'gone' };
    const goneRepeat = {
      id: 'r3',
      template: { type: 'savings_deposit', accountId: 'gone' },
    } as RecurringItem;
    const noTemplate = { id: 'r4' } as RecurringItem;
    expect(
      orphanSavings([save, payOff], [fund, car, gone], [repeat, goneRepeat, noTemplate]),
    ).toEqual({
      accountIds: ['gone'],
      recurringIds: ['r3'],
    });
    expect(orphanSavings([save], [fund], [])).toEqual({ accountIds: [], recurringIds: [] });
  });
});
