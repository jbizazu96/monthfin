import {
  averagePaid,
  debtBalanceHistory,
  nextMilestone,
  originalDebt,
  paidOffShare,
  paidSince,
  payoffMonth,
  totalDebtHistory,
  totalSavingsHistory,
  type DatedBalanceEntry,
} from '../debts';

const car = {
  id: 'car',
  type: 'debt' as const,
  openingBalanceCents: 1000000,
  openedOn: '2026-10-05',
};
const card = {
  id: 'card',
  type: 'credit_card' as const,
  openingBalanceCents: 200000,
  openedOn: '2026-12-01',
};
const fund = {
  id: 'fund',
  type: 'savings' as const,
  openingBalanceCents: 50000,
  openedOn: '2026-10-01',
};

const entries: DatedBalanceEntry[] = [
  { type: 'debt_payment', amountCents: 35000, accountId: 'car', date: '2026-10-27' },
  { type: 'debt_payment', amountCents: 35000, accountId: 'car', date: '2026-11-27' },
  { type: 'new_debt', amountCents: 50000, accountId: 'car', date: '2026-11-30' },
  { type: 'debt_payment', amountCents: 35000, accountId: 'car', date: '2026-12-27' },
  { type: 'debt_payment', amountCents: 20000, accountId: 'card', date: '2026-12-10' },
  { type: 'savings_deposit', amountCents: 10000, accountId: 'fund', date: '2026-12-01' },
];

describe('debt balances over time', () => {
  it('gives the balance at the end of each month', () => {
    expect(debtBalanceHistory(car, entries, ['2026-10', '2026-11', '2026-12'])).toEqual([
      965000, 980000, 945000,
    ]);
  });

  it('adds up debts that existed by each month, leaving out savings', () => {
    expect(totalDebtHistory([car, card, fund], entries, ['2026-09', '2026-11', '2026-12'])).toEqual(
      [0, 980000, 945000 + 180000],
    );
  });
});

describe('savings over time', () => {
  it('adds up savings accounts that existed by each month, leaving out debts', () => {
    expect(totalSavingsHistory([car, fund], entries, ['2026-09', '2026-11', '2026-12'])).toEqual([
      0, 50000, 60000,
    ]);
  });
});

describe('entries dated before an account was added (already in its starting amount)', () => {
  // A goal added Dec 10 with $2,000, and a $500 deposit dated in November.
  const goal = {
    id: 'goal',
    type: 'savings' as const,
    openingBalanceCents: 200000,
    openedOn: '2026-12-10',
  };
  const loan = {
    id: 'loan',
    type: 'debt' as const,
    openingBalanceCents: 1200000,
    openedOn: '2026-12-10',
  };
  const later: DatedBalanceEntry[] = [
    { type: 'savings_deposit', amountCents: 50000, accountId: 'goal', date: '2026-11-15' },
    { type: 'savings_deposit', amountCents: 10000, accountId: 'goal', date: '2026-12-02' },
    { type: 'savings_deposit', amountCents: 30000, accountId: 'goal', date: '2026-12-20' },
    { type: 'debt_payment', amountCents: 35000, accountId: 'loan', date: '2026-11-27' },
    { type: 'new_debt', amountCents: 5000, accountId: 'loan', date: '2026-11-28' },
  ];

  it('walks the chart back from the starting amount, so it climbs where the money went in', () => {
    expect(totalSavingsHistory([goal], later, ['2026-10', '2026-11', '2026-12'])).toEqual([
      0,
      200000 - 50000 - 10000,
      230000,
    ]);
    expect(debtBalanceHistory(loan, later, ['2026-11', '2026-12'])).toEqual([
      1200000 + 35000 - 5000,
      1200000,
    ]);
    expect(totalDebtHistory([loan], later, ['2026-10', '2026-11'])).toEqual([0, 1230000]);
  });

  it('never changes the balance or the debt it started with', () => {
    expect(originalDebt(loan, later)).toBe(1200000);
    expect(paidOffShare(loan, later)).toBe(0);
  });

  it('counts every entry for an account with no added date', () => {
    const old = { id: 'goal', type: 'savings' as const, openingBalanceCents: 200000 };
    expect(debtBalanceHistory(old, later, ['2026-12'])).toEqual([200000]);
    expect(totalSavingsHistory([{ ...old, openedOn: '' }], later, ['2026-12'])).toEqual([290000]);
  });
});

describe('paying a debt off', () => {
  it('sums payments since a date', () => {
    expect(paidSince('car', entries, '2026-11-01')).toBe(70000);
    expect(paidSince('car', entries, '2027-01-01')).toBe(0);
  });

  it('counts the original debt including later borrowing', () => {
    expect(originalDebt(car, entries)).toBe(1050000);
  });

  it('works out the share paid off', () => {
    expect(paidOffShare(car, entries)).toBeCloseTo(1 - 945000 / 1050000);
    expect(paidOffShare({ id: 'x', openingBalanceCents: 0 }, [])).toBe(1);
    expect(
      paidOffShare({ id: 'x', openingBalanceCents: 100 }, [
        { type: 'debt_payment', amountCents: 500, accountId: 'x' },
      ]),
    ).toBe(1);
    expect(
      paidOffShare({ id: 'x', openingBalanceCents: 100 }, [
        { type: 'adjustment', amountCents: 50, accountId: 'x' },
      ]),
    ).toBe(0);
  });

  it('finds the next 10% milestone', () => {
    expect(nextMilestone(0.285, 100000)).toEqual({ percent: 30, awayCents: 1500 });
    expect(nextMilestone(0.3, 100000)).toEqual({ percent: 40, awayCents: 10000 });
    expect(nextMilestone(0, 100000)).toEqual({ percent: 10, awayCents: 10000 });
    expect(nextMilestone(0.99999, 100000)).toEqual({ percent: 100, awayCents: 1 });
    expect(nextMilestone(1, 100000)).toBeNull();
    expect(nextMilestone(0.5, 0)).toBeNull();
  });

  it('finds the payoff month, sooner with extra, never when interest wins', () => {
    const debt = { balanceCents: 120000, monthlyCents: 10000 };
    expect(payoffMonth(debt, '2026-12')).toBe('2027-12');
    expect(payoffMonth(debt, '2026-12', 10000)).toBe('2027-06');
    expect(
      payoffMonth({ balanceCents: 1000000, apr: 30, monthlyCents: 100 }, '2026-12'),
    ).toBeNull();
  });
});

describe('averagePaid', () => {
  const pay = (date: string, amountCents: number, accountId = 'car') => ({
    type: 'debt_payment' as const,
    accountId,
    amountCents,
    date,
  });

  it('averages the last 3 finished months, counting a month with no payment as $0', () => {
    const entries = [
      pay('2026-08-05', 10000), // too old
      pay('2026-10-05', 30000),
      pay('2026-11-05', 15000),
      pay('2026-11-20', 15000),
      pay('2026-12-02', 99900), // this month: not finished yet
      pay('2026-11-05', 50000, 'card'),
      { type: 'new_debt' as const, accountId: 'car', amountCents: 70000, date: '2026-11-01' },
    ];
    // Sep 2026 opening: Oct $300, Nov $300, and Sep with nothing = $600 / 3.
    expect(averagePaid({ id: 'car', openedOn: '2026-08-01' }, entries, '2026-12')).toBe(20000);
    // Added in October: only Oct and Nov count.
    expect(averagePaid({ id: 'car', openedOn: '2026-10-15' }, entries, '2026-12')).toBe(30000);
  });

  it('is null before the debt has a finished month', () => {
    expect(averagePaid({ id: 'car', openedOn: '2026-12-01' }, [], '2026-12')).toBeNull();
  });
});
