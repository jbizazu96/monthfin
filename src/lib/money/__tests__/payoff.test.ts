import {
  MAX_PAYOFF_MONTHS,
  monthlyInterest,
  monthsToPayoff,
  orderDebts,
  type PayoffDebt,
  projectBalances,
  simulatePayoff,
  whatIfPayMore,
} from '../payoff';

describe('monthlyInterest', () => {
  it('is balance x APR / 12, rounded to the cent', () => {
    expect(monthlyInterest(1189230, 4.9)).toBe(4856); // $11,892.30 at 4.9%
  });

  it('is zero with no balance or no rate', () => {
    expect(monthlyInterest(0, 4.9)).toBe(0);
    expect(monthlyInterest(100000, 0)).toBe(0);
    expect(monthlyInterest(100000)).toBe(0);
  });
});

describe('monthsToPayoff', () => {
  it('pays off a zero-interest debt exactly', () => {
    expect(monthsToPayoff(100000, 0, 25000)).toBe(4);
    expect(monthsToPayoff(100100, undefined, 25000)).toBe(5);
  });

  it('amortizes with interest (car loan from the mockup: $11,892.30 at 4.9%, $350/mo)', () => {
    expect(monthsToPayoff(1189230, 4.9, 35000)).toBe(37); // Dec 2026 + 37 months = Jan 2030
  });

  it('is 0 when nothing is owed', () => {
    expect(monthsToPayoff(0, 10, 100)).toBe(0);
  });

  it('is null when the payment does not cover interest', () => {
    expect(monthsToPayoff(1000000, 24, 20000)).toBeNull(); // interest is $200
    expect(monthsToPayoff(1000000, 24, 19999)).toBeNull();
  });

  it('is null when payoff would take longer than the cap', () => {
    expect(monthsToPayoff(MAX_PAYOFF_MONTHS * 100 + 100, 0, 100)).toBeNull();
  });
});

describe('whatIfPayMore', () => {
  it('shows how much sooner an extra payment finishes', () => {
    expect(whatIfPayMore(1189230, 4.9, 35000, 10000)).toEqual({ months: 29, monthsSaved: 8 });
  });

  it('saves the whole unknown when the current payment never finishes', () => {
    expect(whatIfPayMore(1000000, 24, 15000, 10000)).toMatchObject({ monthsSaved: 0 });
  });

  it('is null when even the bigger payment does not cover interest', () => {
    expect(whatIfPayMore(1000000, 24, 10000, 5000)).toBeNull();
  });
});

const debts: PayoffDebt[] = [
  { id: 'car', balanceCents: 1189230, apr: 4.9, minPaymentCents: 35000 },
  { id: 'student', balanceCents: 2120645, apr: 6.5, minPaymentCents: 18000 },
  { id: 'card', balanceCents: 214687, apr: 24.99, minPaymentCents: 5000 },
  { id: 'percy', balanceCents: 100000, minPaymentCents: 0 },
];

describe('orderDebts', () => {
  it('avalanche puts the highest rate first', () => {
    expect(orderDebts(debts, 'avalanche').map((d) => d.id)).toEqual([
      'card',
      'student',
      'car',
      'percy',
    ]);
  });

  it('snowball puts the smallest balance first', () => {
    expect(orderDebts(debts, 'snowball').map((d) => d.id)).toEqual([
      'percy',
      'card',
      'car',
      'student',
    ]);
  });

  it('breaks ties sensibly', () => {
    const tied: PayoffDebt[] = [
      { id: 'a', balanceCents: 500, apr: 5, minPaymentCents: 10 },
      { id: 'b', balanceCents: 100, apr: 5, minPaymentCents: 10 },
      { id: 'c', balanceCents: 100, apr: 9, minPaymentCents: 10 },
    ];
    expect(orderDebts(tied, 'avalanche').map((d) => d.id)).toEqual(['c', 'b', 'a']);
    expect(orderDebts(tied, 'snowball').map((d) => d.id)).toEqual(['c', 'b', 'a']);
  });

  it('treats a missing rate as 0%', () => {
    const noRate: PayoffDebt[] = [
      { id: 'family', balanceCents: 100, minPaymentCents: 10 },
      { id: 'loan', balanceCents: 100, apr: 3, minPaymentCents: 10 },
    ];
    expect(orderDebts(noRate, 'avalanche').map((d) => d.id)).toEqual(['loan', 'family']);
    expect(orderDebts([...noRate].reverse(), 'snowball').map((d) => d.id)).toEqual([
      'loan',
      'family',
    ]);
  });
});

describe('simulatePayoff', () => {
  it('matches the single-debt formula when there is one debt', () => {
    const plan = simulatePayoff([debts[0]]);
    expect(plan?.months).toBe(monthsToPayoff(1189230, 4.9, 35000));
    expect(plan?.payoffMonthById.car).toBe(plan?.months);
  });

  it('rolls freed-up payments into the next debt', () => {
    const plan = simulatePayoff(debts, 0, 'avalanche');
    expect(plan).not.toBeNull();
    // Everything is paid off, each debt has a month, and the zero-minimum debt still gets paid.
    for (const debt of debts) expect(plan?.payoffMonthById[debt.id]).toBeGreaterThan(0);
    expect(plan?.payoffMonthById.percy).toBe(plan?.months);
  });

  it('finishes sooner with extra money, and avalanche pays the least interest', () => {
    const base = simulatePayoff(debts, 0, 'avalanche');
    const extra = simulatePayoff(debts, 10000, 'avalanche');
    const snowball = simulatePayoff(debts, 10000, 'snowball');
    expect(extra!.months).toBeLessThan(base!.months);
    expect(extra!.totalInterestCents).toBeLessThanOrEqual(snowball!.totalInterestCents);
    expect(snowball!.payoffMonthById.percy).toBeLessThan(extra!.payoffMonthById.percy);
  });

  it('marks debts already at zero as paid in month 0', () => {
    const plan = simulatePayoff([{ id: 'done', balanceCents: 0, minPaymentCents: 100 }]);
    expect(plan).toEqual({
      months: 0,
      payoffMonthById: { done: 0 },
      balancesById: { done: [] },
      totalInterestCents: 0,
    });
  });

  it('keeps each debt’s month-end balances, speeding up when the first one is gone', () => {
    const plan = simulatePayoff(
      [
        { id: 'small', balanceCents: 20000, minPaymentCents: 10000 },
        { id: 'big', balanceCents: 100000, minPaymentCents: 10000 },
      ],
      0,
      'snowball',
    );
    expect(plan?.balancesById.small).toEqual([10000, 0]);
    // $100 a month, then $200 once the small one is paid off.
    expect(plan?.balancesById.big).toEqual([90000, 80000, 60000, 40000, 20000, 0]);
    expect(plan?.payoffMonthById).toEqual({ small: 2, big: 6 });
  });

  it('is null when payments never get ahead of interest', () => {
    expect(
      simulatePayoff([{ id: 'x', balanceCents: 1000000, apr: 24, minPaymentCents: 10000 }]),
    ).toBeNull();
  });

  it('is null when it would take longer than the cap', () => {
    expect(
      simulatePayoff([
        { id: 'slow', balanceCents: MAX_PAYOFF_MONTHS * 100 + 100, minPaymentCents: 100 },
      ]),
    ).toBeNull();
  });
});

describe('projectBalances', () => {
  it('lists each month-end balance down to 0', () => {
    expect(projectBalances(100000, undefined, 30000)).toEqual([70000, 40000, 10000, 0]);
    expect(projectBalances(0, 5, 100)).toEqual([]);
  });

  it('adds interest each month and ends when monthsToPayoff says', () => {
    const ahead = projectBalances(930000, 6.4, 30000);
    expect(ahead).toHaveLength(monthsToPayoff(930000, 6.4, 30000)!);
    // $9,300 + $49.60 interest - $300.
    expect(ahead[0]).toBe(904960);
    expect(ahead.at(-1)).toBe(0);
  });

  it('is empty when the payment never gets ahead of the interest, or takes too long', () => {
    expect(projectBalances(100000, 24, 2000)).toEqual([]);
    expect(projectBalances(MAX_PAYOFF_MONTHS * 100 + 100, undefined, 100)).toEqual([]);
  });
});
