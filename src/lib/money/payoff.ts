import type { Cents } from '@/types';

/** Stop simulating after 50 years; anything longer is treated as "never". */
export const MAX_PAYOFF_MONTHS = 600;

/** One month of interest on a balance, rounded to the cent. `apr` is a percent, e.g. 4.9. */
export function monthlyInterest(balanceCents: Cents, apr = 0): Cents {
  if (balanceCents <= 0 || apr <= 0) return 0;
  return Math.round((balanceCents * apr) / 100 / 12);
}

/**
 * Months until one debt is paid off with a fixed monthly payment.
 * Returns 0 when nothing is owed, and null when the payment does not cover the interest.
 */
export function monthsToPayoff(
  balanceCents: Cents,
  apr: number | undefined,
  paymentCents: Cents,
): number | null {
  let balance = balanceCents;
  let months = 0;
  while (balance > 0) {
    const interest = monthlyInterest(balance, apr);
    if (paymentCents <= interest) return null;
    balance = balance + interest - paymentCents;
    months += 1;
    if (months > MAX_PAYOFF_MONTHS) return null;
  }
  return months;
}

export interface WhatIfResult {
  months: number;
  monthsSaved: number;
}

/** "What if I pay $X more each month": the new payoff time and how many months sooner it is. */
export function whatIfPayMore(
  balanceCents: Cents,
  apr: number | undefined,
  paymentCents: Cents,
  extraCents: Cents,
): WhatIfResult | null {
  const faster = monthsToPayoff(balanceCents, apr, paymentCents + extraCents);
  if (faster === null) return null;
  const current = monthsToPayoff(balanceCents, apr, paymentCents);
  return { months: faster, monthsSaved: current === null ? 0 : current - faster };
}

export type PayoffStrategy = 'avalanche' | 'snowball';

export interface PayoffDebt {
  id: string;
  balanceCents: Cents;
  apr?: number;
  minPaymentCents: Cents;
}

/**
 * Order debts for extra payments.
 * Avalanche: highest interest first (saves the most). Snowball: smallest balance first (quick wins).
 */
export function orderDebts<T extends PayoffDebt>(debts: T[], strategy: PayoffStrategy): T[] {
  const rate = (debt: PayoffDebt) => debt.apr ?? 0;
  return [...debts].sort((a, b) => {
    const byRate = rate(b) - rate(a);
    const byBalance = a.balanceCents - b.balanceCents;
    if (strategy === 'avalanche') return byRate !== 0 ? byRate : byBalance;
    return byBalance !== 0 ? byBalance : byRate;
  });
}

export interface PayoffPlan {
  /** Months until every debt is paid. 0 when there is no debt. */
  months: number;
  /** Month number (1 = next month) each debt is paid off. */
  payoffMonthById: Record<string, number>;
  /**
   * Each debt's balance at the end of each month, from next month until it is paid off (the last
   * one is 0): the debt page's dotted line when it follows the plan. Empty for a debt already at 0.
   */
  balancesById: Record<string, Cents[]>;
  totalInterestCents: Cents;
}

/**
 * Pay every debt's minimum each month, plus `extraCents`, and send whatever is left
 * (including minimums freed by paid-off debts) to the first debt in strategy order.
 * Returns null when the payments never get ahead of the interest.
 */
export function simulatePayoff(
  debts: PayoffDebt[],
  extraCents: Cents = 0,
  strategy: PayoffStrategy = 'avalanche',
): PayoffPlan | null {
  const budget = debts.reduce((sum, debt) => sum + debt.minPaymentCents, 0) + extraCents;
  const balances: Record<string, Cents> = {};
  const payoffMonthById: Record<string, number> = {};
  const balancesById: Record<string, Cents[]> = {};
  for (const debt of debts) {
    balancesById[debt.id] = [];
    balances[debt.id] = Math.max(0, debt.balanceCents);
    if (balances[debt.id] === 0) payoffMonthById[debt.id] = 0;
  }
  const ordered = orderDebts(debts, strategy);
  const owed = () => debts.reduce((sum, debt) => sum + balances[debt.id], 0);
  let totalInterestCents = 0;
  let months = 0;

  while (owed() > 0) {
    months += 1;
    if (months > MAX_PAYOFF_MONTHS) return null;
    const startOwed = owed();

    for (const debt of debts) {
      const interest = monthlyInterest(balances[debt.id], debt.apr);
      totalInterestCents += interest;
      balances[debt.id] += interest;
    }

    // Minimums first, then everything left goes to debts in strategy order.
    let available = budget;
    for (const debt of debts) {
      const pay = Math.min(debt.minPaymentCents, balances[debt.id], available);
      balances[debt.id] -= pay;
      available -= pay;
    }
    for (const debt of ordered) {
      const pay = Math.min(balances[debt.id], available);
      balances[debt.id] -= pay;
      available -= pay;
    }

    for (const debt of debts) {
      if (debt.id in payoffMonthById) continue;
      balancesById[debt.id].push(balances[debt.id]);
      if (balances[debt.id] === 0) payoffMonthById[debt.id] = months;
    }
    if (owed() >= startOwed) return null;
  }

  return { months, payoffMonthById, balancesById, totalInterestCents };
}

/**
 * One debt's balance at the end of each month ahead, paying `paymentCents` a month: from next
 * month until it is paid off (the last one is 0). The dotted "what's ahead" line on the debt
 * page. Empty when nothing is owed, or when the payment never gets ahead of the interest.
 */
export function projectBalances(
  balanceCents: Cents,
  apr: number | undefined,
  paymentCents: Cents,
): Cents[] {
  const balances: Cents[] = [];
  let balance = balanceCents;
  while (balance > 0) {
    const interest = monthlyInterest(balance, apr);
    if (paymentCents <= interest || balances.length >= MAX_PAYOFF_MONTHS) return [];
    balance = Math.max(0, balance + interest - paymentCents);
    balances.push(balance);
  }
  return balances;
}
