import {
  formatMoney,
  PAY_LIMITS,
  type PayBasis,
  type PayBreakdown,
  type PayFrequency,
  type PayInput,
  WEEKS_A_YEAR,
} from '@/lib/money';
import type { Cents, RecurringItem } from '@/types';

/** What the Pay calculator form holds while it's being filled in. */
export interface PayForm {
  basis: PayBasis;
  amountCents: Cents | null;
  hours: string;
  overtime: string;
}

/** Hourly first and an empty hours box (Josue's choice): people type their own hours. */
export function startPayForm(basis: PayBasis = 'hourly'): PayForm {
  return { basis, amountCents: null, hours: '', overtime: '' };
}

/** Whole or half hours ("37.5"); NaN when it isn't a number. */
function readNumber(text: string): number {
  const cleaned = text.trim();
  if (cleaned === '') return 0;
  return /^\d+(\.\d+)?$/.test(cleaned) ? Number(cleaned) : NaN;
}

/**
 * Read the form. `ready` is false until pay and hours are filled in; `problem` is a friendly
 * message for numbers over the limits, and `problemField` the box it is about (outlined red).
 */
export function readPayForm(form: PayForm): {
  ready: boolean;
  problem: string | null;
  problemField: 'hours' | 'overtime' | null;
  input: PayInput | null;
} {
  const hours = readNumber(form.hours);
  const overtime = form.basis === 'hourly' ? readNumber(form.overtime) : 0;
  let problem: string | null = null;
  let problemField: 'hours' | 'overtime' | null = null;
  if (Number.isNaN(hours) || Number.isNaN(overtime)) {
    problem = 'Use numbers only, like 40 or 37.5.';
    problemField = Number.isNaN(hours) ? 'hours' : 'overtime';
  } else if (hours > PAY_LIMITS.hours) {
    problem = `Hours a week go up to ${PAY_LIMITS.hours}.`;
    problemField = 'hours';
  } else if (overtime > PAY_LIMITS.overtime) {
    problem = `Overtime goes up to ${PAY_LIMITS.overtime} hours a week.`;
    problemField = 'overtime';
  }
  const filled = (form.amountCents ?? 0) > 0 && hours > 0;
  const input: PayInput | null =
    filled && !problem
      ? {
          basis: form.basis,
          amountCents: form.amountCents ?? 0,
          hoursPerWeek: hours,
          // A year has 52 weeks (Josue's rule: not something to change).
          weeksPerYear: WEEKS_A_YEAR,
          overtimeHours: overtime,
        }
      : null;
  return { ready: input !== null, problem, problemField, input };
}

/** The inputs as route params, so each step can be opened again from Back. */
export type PayParams = Record<'basis' | 'amount' | 'hours' | 'ot', string>;

export function toPayParams(input: PayInput): PayParams {
  return {
    basis: input.basis,
    amount: String(input.amountCents),
    hours: String(input.hoursPerWeek),
    ot: String(input.overtimeHours),
  };
}

/** Back from the params; null when they're missing or wrong (the screen goes back). */
export function fromPayParams(params: Partial<Record<string, string>>): PayInput | null {
  const basis = params.basis;
  if (basis !== 'hourly' && basis !== 'yearly') return null;
  const form: PayForm = {
    basis,
    amountCents: Number(params.amount),
    hours: params.hours ?? '',
    overtime: params.ot === '0' ? '' : (params.ot ?? ''),
  };
  if (!Number.isInteger(form.amountCents)) return null;
  return readPayForm(form).input;
}

/** $23 or $23.50: no ".00" when the amount is whole dollars. */
export function shortMoney(cents: Cents): string {
  return formatMoney(cents, { whole: Math.round(cents) % 100 === 0 });
}

const plural = (n: number, one: string, many: string) =>
  `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** The green card: the number they didn't type, and a sentence with their own hours. */
export function payHeadline(
  input: PayInput,
  pay: PayBreakdown,
): { label: string; cents: Cents; sentence: string } {
  const at = `at ${plural(input.hoursPerWeek, 'hour', 'hours')} a week for ${plural(input.weeksPerYear, 'week', 'weeks')} (${plural(pay.totalHours, 'hour', 'hours')})`;
  if (input.basis === 'yearly') {
    return {
      label: 'An hour, before taxes',
      cents: pay.hourly,
      sentence: `${shortMoney(pay.yearly)} a year is ${formatMoney(pay.hourly)} an hour before taxes, ${at}.`,
    };
  }
  const overtime =
    input.overtimeHours > 0
      ? `, plus ${plural(input.overtimeHours, 'overtime hour', 'overtime hours')} a week at ${formatMoney(pay.overtimeRate)}`
      : '';
  return {
    label: 'A year, before taxes',
    cents: pay.yearly,
    sentence: `At ${shortMoney(pay.hourly)} an hour, you make ${shortMoney(pay.yearly)} a year before taxes, ${at}${overtime}.`,
  };
}

export interface PayRow {
  label: string;
  cents: Cents;
  /** The row they typed ("You entered"). */
  entered: boolean;
}

/** The "Pay breakdown" card, from an hour to a year. */
export function payRows(input: PayInput, pay: PayBreakdown): PayRow[] {
  const dayHours = input.hoursPerWeek / 5;
  const day = Number.isInteger(dayHours) ? String(dayHours) : dayHours.toFixed(1);
  return [
    { label: 'Hourly', cents: pay.hourly, entered: input.basis === 'hourly' },
    { label: `Daily (${day} hrs)`, cents: pay.daily, entered: false },
    {
      label: input.overtimeHours > 0 ? 'Weekly (with overtime)' : 'Weekly',
      cents: pay.weekly,
      entered: false,
    },
    { label: 'Every 2 weeks', cents: pay.biweekly, entered: false },
    { label: 'Twice a month', cents: pay.semimonthly, entered: false },
    { label: 'Monthly', cents: pay.monthly, entered: false },
    { label: 'Yearly', cents: pay.yearly, entered: input.basis === 'yearly' },
  ];
}

export const FREQUENCIES: { value: PayFrequency; label: string }[] = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'biweekly', label: 'Every 2 weeks' },
  { value: 'semimonthly', label: 'Twice a month' },
  { value: 'monthly', label: 'Monthly' },
];

export function frequencyLabel(frequency: PayFrequency): string {
  return FREQUENCIES.find((f) => f.value === frequency)?.label ?? 'Every 2 weeks';
}

/**
 * Step 3 starts on how often the person's own paycheck comes (from onboarding or Bills), else
 * any paycheck in the household's, else every 2 weeks. A yearly paycheck has no chip.
 */
export function paycheckFrequency(items: RecurringItem[], uid: string): PayFrequency {
  const paychecks = items.filter((item) => item.template?.type === 'income');
  const mine = paychecks.find((item) => item.template.memberId === uid) ?? paychecks[0];
  return readFrequency(mine?.frequency);
}

export function readFrequency(value: string | undefined): PayFrequency {
  return FREQUENCIES.find((f) => f.value === value)?.value ?? 'biweekly';
}
