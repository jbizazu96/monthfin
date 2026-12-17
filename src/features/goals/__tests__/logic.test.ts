import type { Account, Entry, Goal, MonthSummary, RecurringItem } from '@/types';

import {
  afterDepositLine,
  depositChoices,
  goalRemoval,
  goalStatus,
  orphanSavings,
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
      line: 'On track · $100 a month',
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

  it('offers $100, the suggestion and $500 without repeats', () => {
    expect(depositChoices(41700)).toEqual([10000, 41700, 50000]);
    expect(depositChoices(10000)).toEqual([10000, 50000]);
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
