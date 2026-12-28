import {
  decimalMark,
  formatMoney,
  PAY_LIMITS,
  type PayBasis,
  type PayBreakdown,
  type PayFrequency,
  payBreakdown,
  type PayInput,
  type TakeHome,
  WEEKS_A_YEAR,
} from '@/lib/money';
import type { Cents } from '@/types';
import { currentLanguage, t } from '@/lib/i18n';

/** What the Pay calculator form holds while it's being filled in. */
export interface PayForm {
  /** null until they pick By the hour or Yearly salary (nothing is picked for them). */
  basis: PayBasis | null;
  amountCents: Cents | null;
  hours: string;
  overtime: string;
}

/**
 * Everything empty (Josue's rule): no way of being paid picked and no hours guessed; people
 * pick and type their own.
 */
export function startPayForm(basis: PayBasis | null = null): PayForm {
  return { basis, amountCents: null, hours: '', overtime: '' };
}

/** Whole or half hours ("37.5"); NaN when it isn't a number. */
function readNumber(text: string): number {
  // French writes 37,5 for 37.5.
  const cleaned = text.trim().replace(',', '.');
  if (cleaned === '') return 0;
  return /^\d+(\.\d+)?$/.test(cleaned) ? Number(cleaned) : NaN;
}

/**
 * What is still missing, all at once, so "See my pay" outlines every empty part in red; the
 * message is about the first one. Empty when nothing is missing.
 */
export function payMissing(form: PayForm): ('basis' | 'amount' | 'hours')[] {
  const missing: ('basis' | 'amount' | 'hours')[] = [];
  if (form.basis === null) missing.push('basis');
  if (!form.amountCents) missing.push('amount');
  if (form.hours.trim() === '' || readNumber(form.hours) === 0) missing.push('hours');
  return missing;
}

/** The red message for the first missing part. */
export function payMissingText(form: PayForm, first: 'basis' | 'amount' | 'hours'): string {
  if (first === 'basis') return t('pay.pickBasis');
  if (first === 'hours') return t('pay.typeHours');
  return form.basis === 'yearly' ? t('pay.typeSalary') : t('pay.typeHourly');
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
    problem = t('pay.numbersOnly');
    problemField = Number.isNaN(hours) ? 'hours' : 'overtime';
  } else if (hours > PAY_LIMITS.hours) {
    problem = t('pay.hoursMax', { max: PAY_LIMITS.hours });
    problemField = 'hours';
  } else if (overtime > PAY_LIMITS.overtime) {
    problem = t('pay.overtimeMax', { max: PAY_LIMITS.overtime });
    problemField = 'overtime';
  }
  const filled = form.basis !== null && (form.amountCents ?? 0) > 0 && hours > 0;
  const input: PayInput | null =
    filled && !problem && form.basis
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

const plural = (n: number, key: 'pay.hours' | 'pay.weeks' | 'pay.overtimeHours') =>
  t(key, { count: n, n: n.toLocaleString(currentLanguage() === 'fr' ? 'fr-FR' : 'en-US') });

/** The green card: the number they didn't type, and a sentence with their own hours. */
export function payHeadline(
  input: PayInput,
  pay: PayBreakdown,
): { label: string; cents: Cents; sentence: string } {
  const at = t('pay.at', {
    hours: plural(input.hoursPerWeek, 'pay.hours'),
    weeks: plural(input.weeksPerYear, 'pay.weeks'),
    total: plural(pay.totalHours, 'pay.hours'),
  });
  if (input.basis === 'yearly') {
    return {
      label: t('pay.anHour'),
      cents: pay.hourly,
      sentence: t('pay.yearlySentence', {
        yearly: shortMoney(pay.yearly),
        hourly: formatMoney(pay.hourly),
        at,
      }),
    };
  }
  const overtime =
    input.overtimeHours > 0
      ? t('pay.plusOvertime', {
          hours: plural(input.overtimeHours, 'pay.overtimeHours'),
          rate: formatMoney(pay.overtimeRate),
        })
      : '';
  return {
    label: t('pay.aYear'),
    cents: pay.yearly,
    sentence: t('pay.hourlySentence', {
      hourly: shortMoney(pay.hourly),
      yearly: shortMoney(pay.yearly),
      at,
      overtime,
    }),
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
  const day = (Number.isInteger(dayHours) ? String(dayHours) : dayHours.toFixed(1)).replace(
    '.',
    decimalMark(),
  );
  return [
    { label: t('pay.hourly'), cents: pay.hourly, entered: input.basis === 'hourly' },
    { label: t('pay.daily', { hours: day }), cents: pay.daily, entered: false },
    {
      label: input.overtimeHours > 0 ? t('pay.weeklyOvertime') : t('pay.weekly'),
      cents: pay.weekly,
      entered: false,
    },
    { label: t('pay.biweekly'), cents: pay.biweekly, entered: false },
    { label: t('pay.semimonthly'), cents: pay.semimonthly, entered: false },
    { label: t('pay.monthly'), cents: pay.monthly, entered: false },
    { label: t('pay.yearly'), cents: pay.yearly, entered: input.basis === 'yearly' },
  ];
}

export const FREQUENCIES: PayFrequency[] = ['weekly', 'biweekly', 'semimonthly', 'monthly'];

export function frequencyLabel(frequency: PayFrequency): string {
  return t(`pay.${frequency}`);
}

export function readFrequency(value: string | undefined): PayFrequency {
  return FREQUENCIES.find((f) => f === value) ?? 'biweekly';
}

/**
 * Questions for the floating "Ask Coach" button on the Pay calculator. Nothing here is saved, so
 * the questions carry the pay worked out on screen (Coach's summary doesn't hold it). Step 1 asks
 * general questions; "What you keep" asks about the share kept.
 */
export function payQuestions(
  page:
    | { kind: 'start' }
    | { kind: 'result'; input: PayInput }
    | { kind: 'compare' }
    | { kind: 'keep'; kept: TakeHome },
): string[] {
  const whole = (cents: Cents) => formatMoney(cents, { whole: true });
  if (page.kind === 'start') {
    return [
      t('pay.qSplit'),
      t('pay.qTaxes'),
      t('pay.qHourlyOrSalary'),
      t('pay.qRaise'),
      t('pay.qOvertime'),
    ];
  }
  if (page.kind === 'result') {
    const pay = payBreakdown(page.input);
    return [
      t('pay.qBudget', { monthly: whole(pay.monthly) }),
      t('pay.qSaveOf', { monthly: whole(pay.monthly) }),
      t('pay.qTakeHomeOf', { yearly: whole(pay.yearly) }),
      t('pay.qSplitOf', { monthly: whole(pay.monthly) }),
      t('pay.qEmergencyOf', { monthly: whole(pay.monthly) }),
    ];
  }
  if (page.kind === 'compare') {
    return [t('pay.qTaxes'), t('pay.qDeductions'), t('pay.qKeepMore'), t('pay.qWithholding')];
  }
  const percent = Math.round(page.kept.keptShare * 100);
  return [
    t('pay.qKept', { percent, monthly: whole(page.kept.monthlyCents) }),
    page.kept.moreThanGross
      ? t('pay.qMoreThanGross')
      : t('pay.qWhereGoes', { percent: 100 - percent }),
    t('pay.qKeepMore'),
    t('pay.qSaveTake', { monthly: whole(page.kept.monthlyCents) }),
    t('pay.qWithholding'),
  ];
}
