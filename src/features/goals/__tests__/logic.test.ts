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
  monthNet,
  fallsShort,
  savingFrom,
  monthProgress,
  savingMonths,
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
      paceCents: 7700,
      plannedCents: 10000,
      thisMonthCents: 0,
      kindLabel: 'Save · by Dec 2027',
      // The line shows this month's amount ($1,000 over Dec through Dec, 13 months), like the
      // goal page.
      line: 'On track · $77 a month',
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
    // $1,200 over Dec through Jun (7 months), set from what was saved when December started.
    expect(s.paceCents).toBe(17200);
    expect(s.thisMonthCents).toBe(5000);
    expect(s.onTrack).toBe(false);
    expect(s.line).toBe('Behind · add $72 more a month to catch up');
  });

  it('uses the pace as the plan for goals without one, and handles no account', () => {
    const s = goalStatus(
      { ...save, monthlyCents: undefined, accountId: undefined },
      [],
      [],
      [],
      '2026-12',
    );
    expect(s.plannedCents).toBe(9300);
    expect(s.doneCents).toBe(0);
    expect(s.onTrack).toBe(true);
  });

  it('says when it is reached', () => {
    const s = goalStatus(save, [fund], [deposit(130000, '2026-12-01')], [], '2026-12');
    expect(s).toMatchObject({ reached: true, share: 1, doneCents: 120000, line: 'Goal reached!' });
  });

  it('ticks off this month once its amount is in', () => {
    const goal = { ...save, monthlyCents: 7700 };
    const before = [deposit(20000, '2026-11-02')];
    const part = goalStatus(goal, [fund], [...before, deposit(3000, '2026-12-05')], [], '2026-12');
    expect(part.progress).toEqual({
      month: '2026-12',
      notStarted: false,
      dueCents: 7700,
      addedCents: 3000,
      leftCents: 4700,
      covered: false,
    });
    expect(part.line).toBe('$30 of $77 added in December');
    const done = goalStatus(goal, [fund], [...before, deposit(8000, '2026-12-05')], [], '2026-12');
    expect(done.progress?.covered).toBe(true);
    expect(done.line).toBe('December’s $77 is in');
  });

  it('counts deposits and withdrawals of the month, never corrections', () => {
    const entries: Dated[] = [
      deposit(9000, '2026-12-02'),
      { type: 'savings_withdrawal', amountCents: 4000, accountId: 'fund', date: '2026-12-10' },
      { type: 'adjustment', amountCents: 50000, accountId: 'fund', date: '2026-12-11' },
      deposit(7000, '2026-11-30'),
      { ...deposit(1000, '2026-12-03'), accountId: 'other' },
    ];
    expect(monthNet('fund', entries, '2026-12')).toBe(5000);
    expect(monthNet(undefined, entries, '2026-12')).toBe(0);
  });

  it('works out the month from what was saved when it started', () => {
    const goal = { targetCents: 1000000, targetDate: '2027-09' as const };
    // $3,000 saved by Dec 1, $630 added in December: $7,000 over 10 months = $700.
    expect(monthProgress(goal, 363000, 63000, '2026-12')).toEqual({
      month: '2026-12',
      notStarted: false,
      dueCents: 70000,
      addedCents: 63000,
      leftCents: 7000,
      covered: false,
    });
    // Money taken out beyond what went in lowers the start; nothing counts as added.
    expect(monthProgress(goal, 300000, -63000, '2026-12')).toMatchObject({
      dueCents: 70000,
      addedCents: 0,
      covered: false,
    });
    // Reached: nothing left this month, and it's "reached", not "covered".
    expect(monthProgress(goal, 1000000, 10000, '2026-12')).toMatchObject({
      leftCents: 0,
      covered: false,
    });
    // Its month is this month: everything left is due now.
    expect(monthProgress(goal, 900000, 0, '2027-09').dueCents).toBe(100000);
  });

  it('waits for its start month', () => {
    // $1,200 by Dec 2027, saving from Mar 2027: 10 months of $120, nothing due before.
    const later = { ...save, startMonth: '2027-03', monthlyCents: 12000 };
    const s = goalStatus(later, [fund], [], [], '2026-12');
    expect(s.progress).toMatchObject({ notStarted: true, dueCents: 0, covered: false });
    expect(s.onTrack).toBe(true);
    expect(s.line).toBe('Starts Mar 2027 · $120 a month');
    expect(savingFrom(later, '2026-12')).toBe('2027-03');
    expect(savingFrom(later, '2027-05')).toBe('2027-05');
    expect(savingFrom(save, '2026-12')).toBe('2026-12');
    expect(goalNeed(later, 0, '2026-12')).toEqual({ monthsLeft: 10, monthlyCents: 12000 });
    // Money put in early lowers each month once saving starts.
    expect(afterAddLine(later, s.progress!, 20000, 20000, '2026-12')).toBe(
      'Then $100 a month from Mar 2027',
    );
    // Both ways count from the start month.
    expect(monthlyChange(later, 0, 20000, '2026-12')?.month).toBe('2027-08');
    expect(replanChoices(later, 0, 10000, '2026-12')).toEqual({
      keepDate: { monthlyCents: 12000 },
      keepMonthly: { month: '2028-02' },
    });
    // Once its month comes, it's due like any other.
    expect(goalStatus(later, [fund], [], [], '2027-03').progress?.dueCents).toBe(12000);
  });

  it('never calls a goal behind over a few cents', () => {
    expect(fallsShort(133400, 133334)).toBe(false);
    expect(fallsShort(133500, 133334)).toBe(true);
    expect(fallsShort(63700, 63700)).toBe(false);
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
      kindLabel: 'Debt · by Jan 2028',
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
    // A debt added this month has no finished month yet, so its set payment is the pace.
    const fresh = { ...car, openedOn: '2026-12-01' };
    const s = goalStatus({ ...payOff, targetDate: '2027-06' }, [fresh], [], [slow], '2026-12');
    expect(s.line).toBe('Behind · debt-free Dec 2028 at this pace');
    expect(s.freeMonth).toBe('2028-12');
  });

  it('follows what was really paid over the last finished months', () => {
    const paid = (date: string): Dated => ({
      type: 'debt_payment',
      amountCents: 4000,
      date,
      accountId: 'car',
    });
    // Oct and Nov 2026 at $40 each, though the set payment is $100.
    const s = goalStatus(
      { ...payOff, targetDate: '2027-06' },
      [car],
      [paid('2026-10-05'), paid('2026-11-05')],
      [],
      '2026-12',
    );
    expect(s.onTrack).toBe(false);
    expect(s.freeMonth).toBe('2029-04');
  });

  it('handles no payment, no account, paid off and a $0 target', () => {
    expect(
      goalStatus(payOff, [{ ...car, minPaymentCents: undefined }], [], [], '2026-12').line,
    ).toBe('Add a monthly payment to see your pace');
    const gone = goalStatus({ ...payOff, accountId: 'x' }, [car], [], [], '2026-12');
    expect(gone.doneCents).toBe(0);
    expect(gone.kindLabel).toBe('Debt · by Jan 2028');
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
    // $4,000 by Dec 2027 at $200 a month, now down to $1,000: $3,000 over Dec through Dec
    // (13 months), or 15 payments of $200 from December: Feb 2028.
    expect(replanChoices(goal, 100000, 20000, '2026-12')).toEqual({
      keepDate: { monthlyCents: 23100 },
      keepMonthly: { month: '2028-02' },
    });
    // Up to $2,500: less a month, or done sooner (8 payments, Dec through Jul).
    expect(replanChoices(goal, 250000, 20000, '2026-12')).toEqual({
      keepDate: { monthlyCents: 11600 },
      keepMonthly: { month: '2027-07' },
    });
    // Nothing to choose: reached, no monthly amount, or the same either way.
    expect(replanChoices(goal, 400000, 20000, '2026-12')).toBeNull();
    expect(replanChoices(goal, 150000, 0, '2026-12')).toBeNull();
    expect(replanChoices(goal, 140000, 20000, '2026-12')).toBeNull();
    // Different monthly amounts, but both end in Dec 2027.
    expect(replanChoices(goal, 150000, 20000, '2026-12')).toBeNull();
  });

  it('evens out a typed monthly amount', () => {
    const goal = { targetCents: 1000000 };
    // $6,370 left at $1,000 a month: 7 payments from December, so $910 a month by Jun 2027.
    expect(monthlyChange(goal, 363000, 100000, '2026-12')).toEqual({
      month: '2027-06',
      months: 7,
      monthlyCents: 91000,
    });
    expect(monthlyChange(goal, 363000, 0, '2026-12')).toBeNull();
    expect(monthlyChange(goal, 1000000, 100000, '2026-12')).toBeNull();
    // A tiny amount takes years; the page refuses past GOAL_MAX_MONTHS.
    expect(monthlyChange(goal, 0, 1000, '2026-12')?.months).toBe(1000);
  });

  it('needs one amount a month, through the goal month', () => {
    // Josue's example: $10,000 by Sep 2027 with $3,630 saved in Dec 2026: $6,370 over Dec
    // through Sep, 10 months (Josue's choice: this month counts).
    const goal = { targetCents: 1000000, targetDate: '2027-09' as const };
    expect(savingMonths('2026-12', '2027-09')).toBe(10);
    expect(goalNeed(goal, 363000, '2026-12')).toEqual({ monthsLeft: 10, monthlyCents: 63700 });
    expect(goalNeed(goal, 1000000, '2026-12').monthlyCents).toBe(0);
    // Past its month: all of it now.
    expect(goalNeed(goal, 900000, '2027-10')).toEqual({ monthsLeft: 1, monthlyCents: 100000 });
    const december = { dueCents: 63700, addedCents: 0 };
    expect(afterAddLine(goal, december, 393000, 30000, '2026-12')).toBe(
      '$337 more to finish December',
    );
    expect(afterAddLine(goal, december, 363050, 50, '2026-12')).toBe(
      '$636.50 more to finish December',
    );
    // $5,670 left after December's $700, over Jan through Sep: $630.
    expect(afterAddLine(goal, december, 433000, 70000, '2026-12')).toBe(
      'December done. Then $630 a month until Sep 2027',
    );
    expect(afterAddLine(goal, { dueCents: 100000, addedCents: 0 }, 950000, 50000, '2027-09')).toBe(
      '$500 more to finish September',
    );
    expect(afterAddLine(goal, { dueCents: 10000, addedCents: 0 }, 950000, 50000, '2027-09')).toBe(
      'September done',
    );
    expect(afterAddLine(goal, december, 1000000, 0, '2026-12')).toBe(
      afterAddLine(goal, december, 1200000, 0, '2026-12'),
    );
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
      { id: 'old', monthlyCents: 9300 },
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
