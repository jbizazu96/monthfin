import type { Cents } from '@/types';

/**
 * Pay calculator (design: MonthFin-pay-calculator-flow.pdf). Gross pay, before taxes, from the
 * person's own pay and hours. Amounts are cents and may hold fractions of a cent
 * ($60,000 / 2,080 hours = 2,884.6¢ an hour): round only when showing them.
 */

export type PayBasis = 'hourly' | 'yearly';

/** How often a paycheck comes, for comparing with a real one. */
export type PayFrequency = 'weekly' | 'biweekly' | 'semimonthly' | 'monthly';

export const PAY_LIMITS = { hours: 100, overtime: 60 } as const;
/** Weeks in a year: the calculator always uses 52. */
export const WEEKS_A_YEAR = 52;
/** Overtime is paid at time and a half (hourly pay only). */
export const OVERTIME_RATE = 1.5;

export interface PayInput {
  basis: PayBasis;
  /** An hour's pay (hourly) or a year's (yearly). */
  amountCents: Cents;
  hoursPerWeek: number;
  weeksPerYear: number;
  /** Extra hours a week at 1.5x; ignored for a yearly salary. */
  overtimeHours: number;
}

export interface PayBreakdown {
  /** The base rate (without overtime). */
  hourly: Cents;
  daily: Cents;
  /** With overtime when there is some. */
  weekly: Cents;
  biweekly: Cents;
  semimonthly: Cents;
  monthly: Cents;
  yearly: Cents;
  /** Regular hours a year: hours a week x paid weeks. */
  totalHours: number;
  /** Overtime hours a year. */
  overtimeHours: number;
  /** The overtime rate (hourly x 1.5), 0 without overtime. */
  overtimeRate: Cents;
}

/** What the pay works out to per hour, day, week, paycheck, month and year. */
export function payBreakdown(input: PayInput): PayBreakdown {
  const totalHours = input.hoursPerWeek * input.weeksPerYear;
  const overtime = input.basis === 'hourly' ? input.overtimeHours : 0;
  const hourly =
    input.basis === 'hourly'
      ? input.amountCents
      : totalHours > 0
        ? input.amountCents / totalHours
        : 0;
  const overtimeRate = overtime > 0 ? hourly * OVERTIME_RATE : 0;
  const weekly = hourly * input.hoursPerWeek + overtimeRate * overtime;
  const yearly = input.basis === 'hourly' ? weekly * input.weeksPerYear : input.amountCents;
  return {
    hourly,
    daily: hourly * (input.hoursPerWeek / 5),
    weekly,
    biweekly: weekly * 2,
    semimonthly: yearly / 24,
    monthly: yearly / 12,
    yearly,
    totalHours,
    overtimeHours: overtime * input.weeksPerYear,
    overtimeRate,
  };
}

/** Paychecks in a month, on average. */
export const PAYCHECKS_A_MONTH: Record<PayFrequency, number> = {
  weekly: 52 / 12,
  biweekly: 26 / 12,
  semimonthly: 2,
  monthly: 1,
};

/** Gross pay on one paycheck of that frequency. */
export function grossPerPaycheck(pay: PayBreakdown, frequency: PayFrequency): Cents {
  switch (frequency) {
    case 'weekly':
      return pay.weekly;
    case 'biweekly':
      return pay.biweekly;
    case 'semimonthly':
      return pay.semimonthly;
    case 'monthly':
      return pay.monthly;
  }
}

export interface TakeHome {
  grossCents: Cents;
  takeHomeCents: Cents;
  /** Gross minus take-home (negative when take-home is more than gross). */
  deductionsCents: Cents;
  /** Take-home / gross, 0 to 1 or more; 0 when there's no gross. */
  keptShare: number;
  monthlyCents: Cents;
  /** Take-home per hour worked, overtime hours included. */
  hourlyCents: Cents;
  /** Take-home more than gross: the hours, rate or frequency are probably off. */
  moreThanGross: boolean;
}

/** "What you keep": a real paycheck's take-home against the gross from the person's numbers. */
export function compareTakeHome(
  pay: PayBreakdown,
  frequency: PayFrequency,
  takeHomeCents: Cents,
): TakeHome {
  const grossCents = grossPerPaycheck(pay, frequency);
  const monthlyCents = takeHomeCents * PAYCHECKS_A_MONTH[frequency];
  const hours = pay.totalHours + pay.overtimeHours;
  return {
    grossCents,
    takeHomeCents,
    deductionsCents: grossCents - takeHomeCents,
    keptShare: grossCents > 0 ? takeHomeCents / grossCents : 0,
    monthlyCents,
    hourlyCents: hours > 0 ? (monthlyCents * 12) / hours : 0,
    moreThanGross: takeHomeCents > grossCents,
  };
}
