import { compareTakeHome, grossPerPaycheck, payBreakdown, type PayInput } from '../pay';

const salary: PayInput = {
  basis: 'yearly',
  amountCents: 6_000_000,
  hoursPerWeek: 40,
  weeksPerYear: 52,
  overtimeHours: 5, // ignored for a salary
};
const hourly: PayInput = {
  basis: 'hourly',
  amountCents: 2300,
  hoursPerWeek: 40,
  weeksPerYear: 52,
  overtimeHours: 0,
};
const round = (cents: number) => Math.round(cents);

describe('payBreakdown', () => {
  it('works out a yearly salary (the design example)', () => {
    const pay = payBreakdown(salary);
    expect(pay.totalHours).toBe(2080);
    expect(round(pay.hourly)).toBe(2885);
    expect(round(pay.daily)).toBe(23077);
    expect(round(pay.weekly)).toBe(115385);
    expect(round(pay.biweekly)).toBe(230769);
    expect(pay.semimonthly).toBe(250000);
    expect(pay.monthly).toBe(500000);
    expect(pay.yearly).toBe(6_000_000);
    expect(pay.overtimeHours).toBe(0);
    expect(pay.overtimeRate).toBe(0);
  });

  it('works out hourly pay (the design example)', () => {
    const pay = payBreakdown(hourly);
    expect(pay.hourly).toBe(2300);
    expect(pay.daily).toBe(18400);
    expect(pay.weekly).toBe(92000);
    expect(pay.biweekly).toBe(184000);
    expect(round(pay.semimonthly)).toBe(199333);
    expect(round(pay.monthly)).toBe(398667);
    expect(pay.yearly).toBe(4_784_000);
  });

  it('adds overtime at 1.5x to the week, not to the hourly rate', () => {
    const pay = payBreakdown({ ...hourly, overtimeHours: 5 });
    expect(pay.hourly).toBe(2300);
    expect(pay.overtimeRate).toBe(3450);
    expect(pay.weekly).toBe(92000 + 17250);
    expect(pay.yearly).toBe(109250 * 52);
    expect(pay.overtimeHours).toBe(260);
  });

  it('uses the person’s own hours and paid weeks', () => {
    const pay = payBreakdown({ ...salary, hoursPerWeek: 30, weeksPerYear: 50 });
    expect(pay.totalHours).toBe(1500);
    expect(pay.hourly).toBe(4000);
    expect(pay.daily).toBe(24000);
  });

  it('gives 0 an hour for a salary with no hours', () => {
    expect(payBreakdown({ ...salary, hoursPerWeek: 0 }).hourly).toBe(0);
  });
});

describe('grossPerPaycheck', () => {
  it('picks the paycheck for each frequency', () => {
    const pay = payBreakdown(hourly);
    expect(grossPerPaycheck(pay, 'weekly')).toBe(92000);
    expect(grossPerPaycheck(pay, 'biweekly')).toBe(184000);
    expect(grossPerPaycheck(pay, 'semimonthly')).toBe(pay.yearly / 24);
    expect(grossPerPaycheck(pay, 'monthly')).toBe(pay.yearly / 12);
  });
});

describe('compareTakeHome', () => {
  it('shows what is kept from each paycheck (the design example)', () => {
    const kept = compareTakeHome(payBreakdown(salary), 'biweekly', 187000);
    expect(round(kept.grossCents)).toBe(230769);
    expect(round(kept.deductionsCents)).toBe(43769);
    expect(Math.round(kept.keptShare * 100)).toBe(81);
    expect(round(kept.monthlyCents)).toBe(405167);
    expect(round(kept.hourlyCents)).toBe(2338);
    expect(kept.moreThanGross).toBe(false);
  });

  it('counts overtime hours in take-home an hour, and paychecks a month by frequency', () => {
    const pay = payBreakdown({ ...hourly, overtimeHours: 5 });
    const kept = compareTakeHome(pay, 'weekly', 90000);
    expect(kept.monthlyCents).toBe((90000 * 52) / 12);
    expect(kept.hourlyCents).toBe((90000 * 52) / (2080 + 260));
    expect(compareTakeHome(pay, 'semimonthly', 1000).monthlyCents).toBe(2000);
    expect(compareTakeHome(pay, 'monthly', 1000).monthlyCents).toBe(1000);
  });

  it('flags take-home over gross, and copes with no pay or hours', () => {
    expect(compareTakeHome(payBreakdown(hourly), 'weekly', 100000).moreThanGross).toBe(true);
    const none = compareTakeHome(payBreakdown({ ...hourly, amountCents: 0 }), 'weekly', 500);
    expect(none.keptShare).toBe(0);
    const noHours = payBreakdown({ ...salary, hoursPerWeek: 0 });
    expect(compareTakeHome(noHours, 'monthly', 500).hourlyCents).toBe(0);
  });
});
