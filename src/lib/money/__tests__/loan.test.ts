import { MAX_PAYOFF_MONTHS } from '../payoff';
import { loanPayment, loanSummary, monthlyRate, payExtra, payOffLoan } from '../loan';

describe('monthlyRate', () => {
  it('is the yearly percent spread over 12 months', () => {
    expect(monthlyRate(6)).toBeCloseTo(0.005, 10);
    expect(monthlyRate(0)).toBe(0);
  });
});

describe('loanPayment', () => {
  it('uses the amortization formula', () => {
    // $25,000 at 7% for 60 months: $495.03 (any loan calculator agrees).
    expect(loanPayment(2500000, 7, 60)).toBe(49503);
    // $300,000 at 6.5% for 30 years: $1,896.20.
    expect(loanPayment(30000000, 6.5, 360)).toBe(189620);
  });

  it('splits evenly with no interest', () => {
    expect(loanPayment(1200000, 0, 12)).toBe(100000);
  });

  it('is 0 for nothing borrowed or no months', () => {
    expect(loanPayment(0, 7, 60)).toBe(0);
    expect(loanPayment(100000, 7, 0)).toBe(0);
  });
});

describe('loanSummary', () => {
  it('adds up the payments and the interest', () => {
    const plan = loanSummary(2500000, 7, 60);
    expect(plan).not.toBeNull();
    expect(plan?.paymentCents).toBe(49503);
    expect(plan?.months).toBe(60);
    // The last payment clears the rounding, so the total is within a few cents of 60 × $495.03.
    expect(Math.abs((plan?.totalPaidCents ?? 0) - 49503 * 60)).toBeLessThan(100);
    expect(plan?.totalInterestCents).toBe((plan?.totalPaidCents ?? 0) - 2500000);
    // First month: $25,000 × 7% ÷ 12 = $145.83 interest, the rest goes to the loan.
    expect(plan?.firstInterestCents).toBe(14583);
    expect(plan?.firstPrincipalCents).toBe(49503 - 14583);
  });

  it('has no interest at 0%', () => {
    expect(loanSummary(1200000, 0, 12)).toMatchObject({
      paymentCents: 100000,
      months: 12,
      totalPaidCents: 1200000,
      totalInterestCents: 0,
      firstInterestCents: 0,
      firstPrincipalCents: 100000,
    });
  });

  it('is null for a length out of range or nothing borrowed', () => {
    expect(loanSummary(100000, 5, 0)).toBeNull();
    expect(loanSummary(100000, 5, MAX_PAYOFF_MONTHS + 1)).toBeNull();
    expect(loanSummary(0, 5, 12)).toBeNull();
  });

  it('a one-month loan is paid in one go', () => {
    expect(loanSummary(100000, 12, 1)).toMatchObject({ months: 1, totalPaidCents: 101000 });
  });
});

describe('payOffLoan', () => {
  it('is null when the payment does not cover the interest', () => {
    expect(payOffLoan(1000000, 24, 20000)).toBeNull();
  });

  it('gives up after 50 years', () => {
    // $1,000,000 at 1% paying $1,000 a month would take over 50 years.
    expect(payOffLoan(100000000, 1, 100000)).toBeNull();
  });

  it('stops early when the payment is bigger than what is owed', () => {
    expect(payOffLoan(5000, 0, 10000)).toMatchObject({
      months: 1,
      totalPaidCents: 5000,
      firstPrincipalCents: 5000,
    });
  });
});

describe('payExtra', () => {
  it('pays off sooner and saves interest', () => {
    const result = payExtra(2500000, 7, 60, 10000);
    expect(result).not.toBeNull();
    expect(result?.months).toBeLessThan(60);
    expect(result?.monthsSaved).toBe(60 - (result?.months ?? 0));
    expect(result?.interestSavedCents).toBeGreaterThan(0);
  });

  it('is null with no extra or no loan', () => {
    expect(payExtra(2500000, 7, 60, 0)).toBeNull();
    expect(payExtra(0, 7, 60, 10000)).toBeNull();
  });
});
