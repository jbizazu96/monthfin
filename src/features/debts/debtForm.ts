import type { IconKey } from '@/components/iconKeys';
import { t, type TextKey } from '@/lib/i18n';
import { parseDateKey } from '@/lib/money';
import type { AccountType, Cents, DateKey } from '@/types';

export type DebtKind = Exclude<AccountType, 'savings'>;

/** Example amounts shown in the empty boxes, so people see what to type. */
export interface DebtExamples {
  /** Example amounts in cents, shown in the empty boxes. */
  balance: Cents;
  payment: Cents;
  rate: string;
}

export interface DebtSuggestion {
  name: string;
  type: DebtKind;
  /** Shown on its tile in onboarding. */
  icon: IconKey;
  examples: DebtExamples;
}

const SUGGESTIONS: (Omit<DebtSuggestion, 'name'> & { name: TextKey })[] = [
  {
    name: 'debts.carLoan',
    icon: 'car',
    type: 'debt',
    examples: { balance: 1200000, payment: 35000, rate: '6.5' },
  },
  {
    name: 'debts.studentLoan',
    icon: 'graduation-cap',
    type: 'debt',
    examples: { balance: 2000000, payment: 25000, rate: '5.5' },
  },
  {
    name: 'debts.creditCard',
    icon: 'credit-card',
    type: 'credit_card',
    examples: { balance: 300000, payment: 10000, rate: '24' },
  },
  {
    name: 'debts.personalLoan',
    icon: 'hand-coins',
    type: 'debt',
    examples: { balance: 500000, payment: 20000, rate: '11' },
  },
  {
    name: 'debts.medicalBill',
    icon: 'stethoscope',
    type: 'debt',
    examples: { balance: 150000, payment: 10000, rate: '0' },
  },
  {
    name: 'debts.mortgage',
    icon: 'house',
    type: 'debt',
    examples: { balance: 25000000, payment: 160000, rate: '6.8' },
  },
];

/**
 * Common debts, offered as one-tap starters (no amounts are filled in), named in the person's
 * language (the name is saved with the debt).
 */
export function debtSuggestions(): DebtSuggestion[] {
  return SUGGESTIONS.map((suggestion) => ({ ...suggestion, name: t(suggestion.name) }));
}

export const DEFAULT_DEBT_EXAMPLES: DebtExamples = {
  balance: 500000,
  payment: 15000,
  rate: '4.9',
};

/** What the debt form holds while someone is typing. */
export interface DebtFormState {
  examples: DebtExamples;
  name: string;
  type: DebtKind;
  balanceCents: Cents | null;
  minPaymentCents: Cents | null;
  rate: string;
  nextDue: DateKey | null;
}

export const EMPTY_DEBT_FORM: DebtFormState = {
  examples: DEFAULT_DEBT_EXAMPLES,
  name: '',
  type: 'debt',
  balanceCents: null,
  minPaymentCents: null,
  rate: '',
  nextDue: null,
};

/** A start for the form, from a suggestion or blank. */
export function debtFormFrom(suggestion?: DebtSuggestion): DebtFormState {
  return suggestion
    ? {
        ...EMPTY_DEBT_FORM,
        name: suggestion.name,
        type: suggestion.type,
        examples: suggestion.examples,
      }
    : EMPTY_DEBT_FORM;
}

/** A debt as the form gives it back once everything is filled in right. */
export interface DebtInput {
  name: string;
  type: DebtKind;
  balanceCents: Cents;
  minPaymentCents: Cents;
  /** Yearly interest as a percent, e.g. 4.9. */
  interestRate?: number;
  /** Day of the month the payment is due (1-31), from the next due date. */
  dueDay: number;
  nextDue: DateKey;
}

/**
 * What readDebtForm (and the forms around it) says is missing, as text keys: show them with
 * t(), and DebtFields outlines the box the message is about.
 */
export const DEBT_FORM_ERRORS = {
  name: 'debts.errors.name',
  balance: 'debts.errors.balance',
  payment: 'debts.errors.payment',
  rate: 'debts.errors.rate',
  rateMissing: 'debts.errors.rateMissing',
  nextDue: 'debts.errors.nextDue',
} as const satisfies Record<string, TextKey>;

/**
 * Turn the form into a debt, or explain what to fix. With `requireAll` (onboarding, Josue's rule)
 * the monthly payment and the interest rate are required too (0% is a fine answer).
 */
export function readDebtForm(
  form: DebtFormState,
  { requireAll = false }: { requireAll?: boolean } = {},
): { debt: DebtInput } | { error: string } {
  const name = form.name.trim();
  if (!name) return { error: t(DEBT_FORM_ERRORS.name) };
  if (!form.balanceCents) return { error: t(DEBT_FORM_ERRORS.balance) };
  if (requireAll && !form.minPaymentCents) return { error: t(DEBT_FORM_ERRORS.payment) };
  if (requireAll && form.rate.trim() === '') return { error: t(DEBT_FORM_ERRORS.rateMissing) };
  // "4,9" (French) and "4.9" both work.
  const rate =
    form.rate.trim() === '' ? undefined : Number(form.rate.replace('%', '').replace(',', '.'));
  if (rate !== undefined && (!Number.isFinite(rate) || rate < 0 || rate > 100)) {
    return { error: t(DEBT_FORM_ERRORS.rate) };
  }
  if (!form.nextDue) return { error: t(DEBT_FORM_ERRORS.nextDue) };
  return {
    debt: {
      name,
      type: form.type,
      balanceCents: form.balanceCents,
      minPaymentCents: form.minPaymentCents ?? 0,
      interestRate: rate,
      dueDay: parseDateKey(form.nextDue).getDate(),
      nextDue: form.nextDue,
    },
  };
}

/** The form filled in from a debt that exists, for Edit debt. */
export function debtFormForEdit(
  account: { name: string; type: AccountType; interestRate?: number },
  leftCents: Cents,
  monthlyCents: Cents,
  nextDue: DateKey | null,
): DebtFormState {
  return {
    examples: DEFAULT_DEBT_EXAMPLES,
    name: account.name,
    type: account.type === 'credit_card' ? 'credit_card' : 'debt',
    balanceCents: leftCents,
    minPaymentCents: monthlyCents,
    rate: account.interestRate !== undefined ? String(account.interestRate) : '',
    nextDue,
  };
}

/**
 * The starting balance that makes "left to pay" what the person typed, keeping every payment
 * logged so far. null when that would need a starting balance below $0.
 */
export function openingForLeft(
  openingCents: Cents,
  currentLeftCents: Cents,
  newLeftCents: Cents,
): Cents | null {
  const opening = openingCents + (newLeftCents - currentLeftCents);
  return opening >= 0 ? opening : null;
}
