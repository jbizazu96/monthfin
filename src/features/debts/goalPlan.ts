import { addMonthsToKey, monthlyInterest, monthsBetween, monthsToPayoff } from '@/lib/money';
import type { Cents, MonthKey } from '@/types';

/**
 * A pay-off goal next to the debt's own pace (Josue's request): when the debt will really be
 * gone, what the goal's month needs each month, whether that fits the money usually left, and a
 * middle way when it doesn't. Pure, so the debt page, the Goals list and New goal agree.
 */

/** What the payment must be to finish in `months` payments, in whole dollars rounded up. */
export function paymentToFinishIn(balanceCents: Cents, apr: number | undefined, months: number) {
  if (balanceCents <= 0) return 0;
  const n = Math.max(1, months);
  const r = (apr ?? 0) / 100 / 12;
  const exact = r > 0 ? (balanceCents * r) / (1 - Math.pow(1 + r, -n)) : balanceCents / n;
  let cents = Math.ceil(exact / 100) * 100;
  // Interest is rounded each month, so check it really finishes, a dollar at a time.
  for (let i = 0; i < 100; i++) {
    const done = monthsToPayoff(balanceCents, apr, cents);
    if (done !== null && done <= n) break;
    cents += 100;
  }
  return cents;
}

/** Interest paid in all until the debt is gone at `paymentCents` a month; null if never. */
export function totalInterest(
  balanceCents: Cents,
  apr: number | undefined,
  paymentCents: Cents,
): Cents | null {
  if (monthsToPayoff(balanceCents, apr, paymentCents) === null) return null;
  let balance = balanceCents;
  let interest = 0;
  while (balance > 0) {
    const month = monthlyInterest(balance, apr);
    interest += month;
    balance = balance + month - paymentCents;
  }
  return interest;
}

/** The month a debt is gone at a fixed payment (payments start next month); null if never. */
export function freeMonthAt(
  balanceCents: Cents,
  apr: number | undefined,
  paymentCents: Cents,
  currentMonth: MonthKey,
): MonthKey | null {
  const months = monthsToPayoff(balanceCents, apr, paymentCents);
  return months === null ? null : addMonthsToKey(currentMonth, months);
}

/** The smallest payment that gets ahead of the interest (whole dollars, at least $1 more). */
export function smallestPayment(balanceCents: Cents, apr: number | undefined): Cents {
  return Math.ceil((monthlyInterest(balanceCents, apr) + 1) / 100) * 100 + 100;
}

export interface PayOffGoalPlan {
  goalMonth: MonthKey;
  /** What the debt gets each month now (what's really paid, or the plan's amount). */
  paceCents: Cents;
  /** When it's gone at that pace; null when the payment doesn't cover the interest. */
  paceMonth: MonthKey | null;
  onTrack: boolean;
  /** Months after (positive) or before (negative) the goal; null when it never finishes. */
  monthsLate: number | null;
  /** The goal month has come (or passed): only paying it all now meets it. */
  goalPassed: boolean;
  /** What each month needs to be gone by the goal month (whole dollars). */
  neededCents: Cents;
  /** How much more that is than the pace (0 when on track). */
  moreCents: Cents;
  /** Interest saved by paying `neededCents` instead of the pace; null when it can't be told. */
  interestSavedCents: Cents | null;
  /** Money usually left a month after savings goals; null when unknown. */
  freeCents: Cents | null;
  /** `moreCents` fits in what's usually left. */
  fits: boolean;
  /** When it doesn't fit: what's usually left (whole $10) added on, and when that finishes. */
  middle: { cents: Cents; month: MonthKey } | null;
  /** When the payment doesn't cover the interest: the least that would. */
  smallestCents: Cents | null;
}

export function payOffGoalPlan(input: {
  balanceCents: Cents;
  apr: number | undefined;
  paceCents: Cents;
  /** The debt-free month to compare with (the payoff plan's, when one is followed). */
  paceMonth: MonthKey | null;
  goalMonth: MonthKey;
  currentMonth: MonthKey;
  freeCents: Cents | null;
}): PayOffGoalPlan {
  const { balanceCents, apr, paceCents, paceMonth, goalMonth, currentMonth, freeCents } = input;
  const months = monthsBetween(currentMonth, goalMonth);
  const goalPassed = months <= 0;
  const onTrack = paceMonth !== null && paceMonth <= goalMonth;
  const neededCents = goalPassed ? balanceCents : paymentToFinishIn(balanceCents, apr, months);
  const moreCents = onTrack ? 0 : Math.max(0, neededCents - paceCents);
  const atPace = paceMonth ? totalInterest(balanceCents, apr, paceCents) : null;
  const atNeeded = totalInterest(balanceCents, apr, neededCents);
  const saved = atPace !== null && atNeeded !== null ? atPace - atNeeded : null;
  const fits = freeCents !== null && moreCents <= freeCents;

  let middle: PayOffGoalPlan['middle'] = null;
  if (!onTrack && !fits && freeCents !== null && freeCents >= 1000) {
    const cents = paceCents + Math.floor(freeCents / 1000) * 1000;
    const month = freeMonthAt(balanceCents, apr, cents, currentMonth);
    if (month && (paceMonth === null || month < paceMonth)) middle = { cents, month };
  }
  return {
    goalMonth,
    paceCents,
    paceMonth,
    onTrack,
    monthsLate: paceMonth ? monthsBetween(goalMonth, paceMonth) : null,
    goalPassed,
    neededCents,
    moreCents,
    interestSavedCents: saved !== null && saved >= 100 ? saved : null,
    freeCents,
    fits,
    middle,
    smallestCents: paceMonth === null ? smallestPayment(balanceCents, apr) : null,
  };
}
