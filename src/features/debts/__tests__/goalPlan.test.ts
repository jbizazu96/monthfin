import {
  freeMonthAt,
  payOffGoalPlan,
  paymentToFinishIn,
  smallestPayment,
  totalInterest,
} from '../goalPlan';

// Josue's example: a $12,000 car loan at 7%, $350 a month, from December 2026.
const car = { balanceCents: 1200000, apr: 7, paceCents: 35000, currentMonth: '2026-12' };
const paceMonth = freeMonthAt(1200000, 7, 35000, '2026-12');

describe('pay-off goal math', () => {
  it('finds the debt-free month at the pace', () => {
    expect(paceMonth).toBe('2030-03');
    expect(freeMonthAt(1200000, 30, 10000, '2026-12')).toBeNull();
  });

  it('works out the payment to finish in time, in whole dollars', () => {
    expect(paymentToFinishIn(1200000, 7, 12)).toBe(103900);
    expect(paymentToFinishIn(1200000, 0, 12)).toBe(100000);
    expect(paymentToFinishIn(1200000, 7, 0)).toBe(paymentToFinishIn(1200000, 7, 1));
    expect(paymentToFinishIn(0, 7, 12)).toBe(0);
  });

  it('adds up the interest, or none when it never ends', () => {
    expect(totalInterest(1200000, 7, 35000)).toBe(142786);
    expect(totalInterest(1200000, 0, 100000)).toBe(0);
    expect(totalInterest(1200000, 30, 10000)).toBeNull();
  });

  it('finds the least payment that beats the interest', () => {
    // $300 of interest a month on $12,000 at 30%.
    expect(smallestPayment(1200000, 30)).toBe(30200);
  });
});

describe('payOffGoalPlan', () => {
  it('shows what Dec 2027 needs, the interest saved, and a middle way', () => {
    const plan = payOffGoalPlan({ ...car, paceMonth, goalMonth: '2027-12', freeCents: 40000 });
    expect(plan).toMatchObject({
      onTrack: false,
      monthsLate: 27,
      neededCents: 103900,
      moreCents: 68900,
      interestSavedCents: 96827,
      fits: false,
      middle: { cents: 75000, month: '2028-05' },
      smallestCents: null,
    });
  });

  it('says when the extra fits what is usually left', () => {
    const plan = payOffGoalPlan({ ...car, paceMonth, goalMonth: '2029-06', freeCents: 40000 });
    expect(plan.fits).toBe(true);
    expect(plan.middle).toBeNull();
    expect(plan.moreCents).toBeLessThanOrEqual(40000);
  });

  it('is on track when the pace finishes first', () => {
    const plan = payOffGoalPlan({ ...car, paceMonth, goalMonth: '2030-06', freeCents: null });
    expect(plan).toMatchObject({ onTrack: true, monthsLate: -3, moreCents: 0, fits: false });
  });

  it('handles a payment that never ends and a goal month already here', () => {
    const stuck = payOffGoalPlan({
      ...car,
      apr: 30,
      paceCents: 10000,
      paceMonth: null,
      goalMonth: '2026-12',
      freeCents: 0,
    });
    expect(stuck).toMatchObject({
      goalPassed: true,
      neededCents: 1200000,
      monthsLate: null,
      interestSavedCents: null,
      middle: null,
      smallestCents: 30200,
    });
  });
});
