import {
  decimalMark,
  type ExtraPaymentResult,
  formatMoney,
  loanSummary,
  type LoanSummary,
  MAX_PAYOFF_MONTHS,
  monthlyRate,
  payExtra,
} from '@/lib/money';
import type { Cents } from '@/types';
import { t } from '@/lib/i18n';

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
  /** "Your car loan", the result's title. */
  yourLoan: string;
}

const LOAN_DATA: Omit<LoanType, 'label' | 'amountLabel' | 'tip' | 'yourLoan'>[] = [
  {
    kind: 'car',
    amountExample: 3000000,
    downPayment: true,
    taxAndInsurance: false,
    rateExample: '7',
    terms: [60, 36, 48, 72],
  },
  {
    kind: 'home',
    amountExample: 35000000,
    downPayment: true,
    taxAndInsurance: true,
    rateExample: '6.5',
    terms: [360, 180],
  },
  {
    kind: 'personal',
    amountExample: 1000000,
    downPayment: false,
    taxAndInsurance: false,
    rateExample: '12',
    terms: [36, 12, 24, 48, 60],
  },
  {
    kind: 'student',
    amountExample: 3000000,
    downPayment: false,
    taxAndInsurance: false,
    rateExample: '6',
    terms: [120, 60, 240],
  },
  {
    kind: 'other',
    amountExample: 500000,
    downPayment: false,
    taxAndInsurance: false,
    rateExample: '10',
    terms: [12, 24, 36, 60],
  },
];

/** The kinds of loan, with their words in the app's language. */
export function loanTypes(): LoanType[] {
  return LOAN_DATA.map((data) => ({
    ...data,
    label: t(`loan.${data.kind}`),
    amountLabel: t(`loan.${data.kind}Amount`),
    yourLoan: t(`loan.${data.kind}Your`),
    tip: t(`loan.${data.kind}Tip`),
  }));
}

export function loanType(kind: LoanKind): LoanType {
  const types = loanTypes();
  return types.find((type) => type.kind === kind) ?? types[types.length - 1];
}

/** "60 months", or "30 years" for whole years from 2 years up. */
export function termLabel(months: number): string {
  if (months >= 24 && months % 12 === 0) return t('loan.years', { count: months / 12 });
  return t('loan.months', { count: months });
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
    return {
      error: t('loan.addAmount', { what: type.amountLabel.toLowerCase() }),
      field: 'amount',
    };
  }
  const downCents = type.downPayment ? (form.downCents ?? 0) : 0;
  if (downCents >= form.amountCents) {
    return {
      error: t('loan.downCovers'),
      field: 'down',
    };
  }
  // French writes 6,5 for 6.5.
  const rateText = form.rate.trim().replace(/\s*%$/, '').replace(',', '.');
  const apr = Number(rateText);
  if (rateText === '' || !/^\d*\.?\d*$/.test(rateText) || !Number.isFinite(apr) || apr > 100) {
    return {
      error: t('loan.addRate'),
      field: 'rate',
    };
  }
  const months = Number(form.months.trim());
  if (!Number.isInteger(months) || months < 1 || months > MAX_PAYOFF_MONTHS) {
    return {
      error: t('loan.addMonths', { max: MAX_PAYOFF_MONTHS }),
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
  return t('loan.percent', { value: String(Number(value.toFixed(4))).replace('.', decimalMark()) });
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
      label: t('loan.borrowedLine'),
      value: t('loan.borrowedValue', {
        price: money(input.priceCents),
        down: money(input.downCents),
        amount: money(input.principalCents),
      }),
    });
  }
  const r = monthlyRate(input.apr);
  if (r > 0) {
    lines.push({
      label: t('loan.rateLine'),
      value: `${percentText(input.apr)} ÷ 12 = ${percentText(r * 100)}`,
    });
    lines.push({
      label: t('loan.paymentLine'),
      value: `${money(input.principalCents)} × r ÷ (1 − (1 + r)^−${input.months}) = ${money(plan.paymentCents)}`,
    });
  } else {
    lines.push({
      label: t('loan.paymentLine'),
      value: `${money(input.principalCents)} ÷ ${input.months} = ${money(plan.paymentCents)}`,
    });
  }
  lines.push({
    label: t('loan.firstLine'),
    value: t('loan.firstValue', {
      interest: money(plan.firstInterestCents),
      principal: money(plan.firstPrincipalCents),
    }),
  });
  lines.push({
    label: t('loan.totalLine'),
    value: t('loan.totalValue', { months: input.months, amount: money(plan.totalPaidCents) }),
  });
  lines.push({
    label: t('loan.interestLine'),
    value: `${money(plan.totalPaidCents)} − ${money(input.principalCents)} = ${money(plan.totalInterestCents)}`,
  });
  return lines;
}

/** "Paying $100 more each month: paid off 11 months sooner and $1,234 less interest." */
export function extraLine(result: LoanResult): string | null {
  const { extra, input } = result;
  if (!extra) return null;
  const whole = (cents: Cents) => formatMoney(cents, { whole: true });
  return t('loan.extraLine', {
    extra: whole(input.extraCents),
    sooner: termLabel(extra.monthsSaved),
    all: termLabel(extra.months),
    saved: whole(extra.interestSavedCents),
  });
}

/**
 * Questions for the floating "Ask Coach" button on the Loan calculator. Nothing here is saved,
 * so Coach's summary doesn't hold the loan: once it's calculated, each question carries it
 * (kind, amount, rate, length, monthly payment). Before that, general questions.
 */
export function loanQuestions(kind: LoanKind | null, result: LoanResult | null): string[] {
  const whole = (cents: Cents) => formatMoney(cents, { whole: true });
  const loan = t(`loan.qA.${kind ?? 'other'}`);
  if (!result) {
    return [
      t('loan.qAfford'),
      kind ? t('loan.qGoodRate', { loan }) : t('loan.qHowInterest'),
      t('loan.qSaveOrBorrow', { loan }),
      t('loan.qHowLong'),
      t('loan.qCredit'),
    ];
  }
  const { input } = result;
  const amount = whole(input.principalCents);
  return [
    t('loan.qThis', {
      loan,
      amount,
      rate: String(input.apr).replace('.', decimalMark()),
      months: input.months,
      monthly: whole(result.monthlyTotalCents),
    }),
    t('loan.qPayExtra', { loan, amount }),
    t('loan.qShorter', { loan, months: input.months }),
    t('loan.qFit', { monthly: whole(result.monthlyTotalCents) }),
    t('loan.qTotal', { loan, amount }),
  ];
}
