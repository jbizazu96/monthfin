import {
  formatMoney,
  loanSummary,
  MAX_PAYOFF_MONTHS,
  monthlyRate,
  payExtra,
  type ExtraPaymentResult,
  type LoanSummary,
} from '@/lib/money';
import type { Cents } from '@/types';

// The loan calculator: what a loan would cost per month, and how the payment is figured.
// Nothing is saved; it is for "what if" questions before borrowing.

export type LoanKind = 'car' | 'home' | 'personal' | 'student' | 'other';

export interface LoanType {
  kind: LoanKind;
  label: string;
  /** What the first amount field asks for. */
  amountLabel: string;
  /** Example loan amount in cents, shown in the empty box. */
  amountExample: Cents;
  /** Car and home loans usually start from a price minus a down payment. */
  downPayment: boolean;
  /** Home loans: property tax and insurance usually go into the monthly payment too. */
  taxAndInsurance: boolean;
  rateExample: string;
  /** Common lengths in months, offered as chips; the first is picked when switching type. */
  terms: number[];
  /** A short tip for this kind of loan. */
  tip: string;
}

export const LOAN_TYPES: LoanType[] = [
  {
    kind: 'car',
    label: 'Car',
    amountLabel: 'Car price',
    amountExample: 3000000,
    downPayment: true,
    taxAndInsurance: false,
    rateExample: '7',
    terms: [60, 36, 48, 72],
    tip: 'A bigger down payment or a shorter loan means less interest. Long loans can leave you owing more than the car is worth.',
  },
  {
    kind: 'home',
    label: 'Home',
    amountLabel: 'Home price',
    amountExample: 35000000,
    downPayment: true,
    taxAndInsurance: true,
    rateExample: '6.5',
    terms: [360, 180],
    tip: 'With less than 20% down, lenders often add mortgage insurance (PMI) until you reach 20%.',
  },
  {
    kind: 'personal',
    label: 'Personal',
    amountLabel: 'Loan amount',
    amountExample: 1000000,
    downPayment: false,
    taxAndInsurance: false,
    rateExample: '12',
    terms: [36, 12, 24, 48, 60],
    tip: 'Rates depend a lot on credit. Check for an origination fee: it is often taken out of the money you get.',
  },
  {
    kind: 'student',
    label: 'Student',
    amountLabel: 'Loan amount',
    amountExample: 3000000,
    downPayment: false,
    taxAndInsurance: false,
    rateExample: '6',
    terms: [120, 60, 240],
    tip: 'Federal student loans have a 10-year standard plan and income-driven plans that lower the payment.',
  },
  {
    kind: 'other',
    label: 'Other',
    amountLabel: 'Loan amount',
    amountExample: 500000,
    downPayment: false,
    taxAndInsurance: false,
    rateExample: '10',
    terms: [12, 24, 36, 60],
    tip: 'Compare loans by the APR and the total paid, not just the monthly payment.',
  },
];

export function loanType(kind: LoanKind): LoanType {
  return LOAN_TYPES.find((t) => t.kind === kind) ?? LOAN_TYPES[LOAN_TYPES.length - 1];
}

/** "60 months", or "30 years" for whole years from 2 years up. */
export function termLabel(months: number): string {
  if (months >= 24 && months % 12 === 0) return `${months / 12} years`;
  return `${months} ${months === 1 ? 'month' : 'months'}`;
}

export interface LoanForm {
  kind: LoanKind;
  amountCents: Cents | null;
  downCents: Cents | null;
  /** As typed, e.g. "6.5". */
  rate: string;
  /** As typed, e.g. "60". */
  months: string;
  taxCents: Cents | null;
  extraCents: Cents | null;
}

export interface LoanInput {
  kind: LoanKind;
  priceCents: Cents;
  downCents: Cents;
  principalCents: Cents;
  apr: number;
  months: number;
  taxCents: Cents;
  extraCents: Cents;
}

/** The box a message is about, so the screen can outline it in red. */
export type LoanField = 'amount' | 'down' | 'rate' | 'months';

/** Check the form; a friendly message for the first thing missing or wrong, and its box. */
export function readLoanForm(
  form: LoanForm,
): { input: LoanInput } | { error: string; field: LoanField } {
  const type = loanType(form.kind);
  if (!form.amountCents) {
    return { error: `Add the ${type.amountLabel.toLowerCase()}.`, field: 'amount' };
  }
  const downCents = type.downPayment ? (form.downCents ?? 0) : 0;
  if (downCents >= form.amountCents) {
    return {
      error: 'The down payment covers the whole price, so there is nothing to borrow.',
      field: 'down',
    };
  }
  const rateText = form.rate.trim().replace(/%$/, '');
  const apr = Number(rateText);
  if (rateText === '' || !/^\d*\.?\d*$/.test(rateText) || !Number.isFinite(apr) || apr > 100) {
    return {
      error: 'Add the interest rate as a percent, like 6.5. Use 0 for no interest.',
      field: 'rate',
    };
  }
  const months = Number(form.months.trim());
  if (!Number.isInteger(months) || months < 1 || months > MAX_PAYOFF_MONTHS) {
    return {
      error: `Add how many monthly payments, from 1 to ${MAX_PAYOFF_MONTHS}.`,
      field: 'months',
    };
  }
  return {
    input: {
      kind: form.kind,
      priceCents: form.amountCents,
      downCents,
      principalCents: form.amountCents - downCents,
      apr,
      months,
      taxCents: type.taxAndInsurance ? (form.taxCents ?? 0) : 0,
      extraCents: form.extraCents ?? 0,
    },
  };
}

export interface LoanResult {
  input: LoanInput;
  plan: LoanSummary;
  /** Payment plus home tax and insurance. */
  monthlyTotalCents: Cents;
  extra: ExtraPaymentResult | null;
}

export function calculateLoan(input: LoanInput): LoanResult {
  // readLoanForm guarantees something to borrow and 1 to 600 months, so there is always a plan.
  const plan = loanSummary(input.principalCents, input.apr, input.months) as LoanSummary;
  return {
    input,
    plan,
    monthlyTotalCents: plan.paymentCents + input.taxCents,
    extra: payExtra(input.principalCents, input.apr, input.months, input.extraCents),
  };
}

/** A percent with up to 4 decimals and no trailing zeros: 0.541666 -> "0.5417%". */
export function percentText(value: number): string {
  return `${Number(value.toFixed(4))}%`;
}

const money = (cents: Cents) => formatMoney(cents);

export interface MathLine {
  label: string;
  value: string;
}

/** "How it's figured": each step with the real numbers, so the payment can be checked. */
export function mathLines(result: LoanResult): MathLine[] {
  const { input, plan } = result;
  const lines: MathLine[] = [];
  if (input.downCents > 0) {
    lines.push({
      label: 'Amount borrowed',
      value: `${money(input.priceCents)} − ${money(input.downCents)} down = ${money(input.principalCents)}`,
    });
  }
  const r = monthlyRate(input.apr);
  if (r > 0) {
    lines.push({
      label: 'Monthly rate (r)',
      value: `${input.apr}% ÷ 12 = ${percentText(r * 100)}`,
    });
    lines.push({
      label: 'Monthly payment',
      value: `${money(input.principalCents)} × r ÷ (1 − (1 + r)^−${input.months}) = ${money(plan.paymentCents)}`,
    });
  } else {
    lines.push({
      label: 'Monthly payment',
      value: `${money(input.principalCents)} ÷ ${input.months} = ${money(plan.paymentCents)}`,
    });
  }
  lines.push({
    label: 'First payment',
    value: `${money(plan.firstInterestCents)} interest, ${money(plan.firstPrincipalCents)} paid down`,
  });
  lines.push({
    label: 'Total paid',
    value: `${input.months} payments = ${money(plan.totalPaidCents)}`,
  });
  lines.push({
    label: 'Total interest',
    value: `${money(plan.totalPaidCents)} − ${money(input.principalCents)} = ${money(plan.totalInterestCents)}`,
  });
  return lines;
}

/** "Paying $100 more each month: paid off 11 months sooner and $1,234 less interest." */
export function extraLine(result: LoanResult): string | null {
  const { extra, input } = result;
  if (!extra) return null;
  const whole = (cents: Cents) => formatMoney(cents, { whole: true });
  return `Paying ${whole(input.extraCents)} more each month: paid off ${termLabel(extra.monthsSaved)} sooner (${termLabel(extra.months)} in all) and ${whole(extra.interestSavedCents)} less interest.`;
}
