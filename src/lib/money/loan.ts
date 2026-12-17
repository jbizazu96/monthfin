import type { Cents } from '@/types';

import { MAX_PAYOFF_MONTHS, monthlyInterest } from './payoff';

/** A rate per month as a fraction: 6% a year is 0.005. `apr` is a yearly percent, e.g. 6. */
export function monthlyRate(apr: number): number {
  return apr / 100 / 12;
}

/**
 * The fixed monthly payment that pays off a loan in `months` (the standard amortization
 * formula): P × r ÷ (1 − (1 + r)^−n), or P ÷ n with no interest. Rounded to the cent.
 */
export function loanPayment(principalCents: Cents, apr: number, months: number): Cents {
  if (principalCents <= 0 || months <= 0) return 0;
  const r = monthlyRate(apr);
  if (r <= 0) return Math.round(principalCents / months);
  return Math.round((principalCents * r) / (1 - Math.pow(1 + r, -months)));
}

export interface LoanSummary {
  paymentCents: Cents;
  /** The real number of payments (the last one is smaller when it only clears what's left). */
  months: number;
  totalPaidCents: Cents;
  totalInterestCents: Cents;
  /** How the first payment splits. */
  firstInterestCents: Cents;
  firstPrincipalCents: Cents;
}

/**
 * Pay a loan month by month: each month's interest is added, then the payment comes off.
 * The final payment is just what is left. With `lastMonth` (a loan of fixed length), that
 * payment clears whatever rounding left over. null when the payment never gets ahead of the
 * interest (or it would take more than 50 years).
 */
export function payOffLoan(
  principalCents: Cents,
  apr: number,
  paymentCents: Cents,
  lastMonth?: number,
): LoanSummary | null {
  if (principalCents <= 0) return null;
  let balance = principalCents;
  let months = 0;
  let paid = 0;
  let interestTotal = 0;
  let firstInterestCents = 0;
  while (balance > 0) {
    const interest = monthlyInterest(balance, apr);
    const payment = months + 1 === lastMonth ? balance + interest : paymentCents;
    if (payment <= interest || months >= MAX_PAYOFF_MONTHS) return null;
    if (months === 0) firstInterestCents = interest;
    const thisPayment = Math.min(payment, balance + interest);
    balance = balance + interest - thisPayment;
    paid += thisPayment;
    interestTotal += interest;
    months += 1;
  }
  return {
    paymentCents,
    months,
    totalPaidCents: paid,
    totalInterestCents: interestTotal,
    firstInterestCents,
    firstPrincipalCents:
      Math.min(paymentCents, principalCents + firstInterestCents) - firstInterestCents,
  };
}

/** A loan of `months` payments: the monthly payment and what it all costs. */
export function loanSummary(
  principalCents: Cents,
  apr: number,
  months: number,
): LoanSummary | null {
  if (months <= 0 || months > MAX_PAYOFF_MONTHS) return null;
  return payOffLoan(principalCents, apr, loanPayment(principalCents, apr, months), months);
}

export interface ExtraPaymentResult {
  months: number;
  monthsSaved: number;
  interestSavedCents: Cents;
}

/** "Pay $X more each month": how much sooner the loan is paid and how much interest it saves. */
export function payExtra(
  principalCents: Cents,
  apr: number,
  months: number,
  extraCents: Cents,
): ExtraPaymentResult | null {
  const plan = loanSummary(principalCents, apr, months);
  if (!plan || extraCents <= 0) return null;
  // Always ahead of the interest: the plain payment already is.
  const faster = payOffLoan(principalCents, apr, plan.paymentCents + extraCents) as LoanSummary;
  return {
    months: faster.months,
    monthsSaved: plan.months - faster.months,
    interestSavedCents: plan.totalInterestCents - faster.totalInterestCents,
  };
}
