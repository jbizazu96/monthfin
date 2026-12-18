import { parseDateKey } from '@/lib/money';
import type { AccountType, Cents, DateKey } from '@/types';

export type DebtKind = Exclude<AccountType, 'savings'>;

/** Example amounts shown in the empty boxes, so people see what to type. */
export interface DebtExamples {
  balance: string;
  payment: string;
  rate: string;
}

export interface DebtSuggestion {
  name: string;
  type: DebtKind;
  examples: DebtExamples;
}

/** Common debts, offered as one-tap starters (no amounts are filled in). */
export const DEBT_SUGGESTIONS: DebtSuggestion[] = [
  {
    name: 'Car loan',
    type: 'debt',
    examples: { balance: '$12,000', payment: '$350', rate: '6.5' },
  },
  {
    name: 'Student loan',
    type: 'debt',
    examples: { balance: '$20,000', payment: '$250', rate: '5.5' },
  },
  {
    name: 'Credit card',
    type: 'credit_card',
    examples: { balance: '$3,000', payment: '$100', rate: '24' },
  },
  {
    name: 'Personal loan',
    type: 'debt',
    examples: { balance: '$5,000', payment: '$200', rate: '11' },
  },
  {
    name: 'Medical bill',
    type: 'debt',
    examples: { balance: '$1,500', payment: '$100', rate: '0' },
  },
  {
    name: 'Mortgage',
    type: 'debt',
    examples: { balance: '$250,000', payment: '$1,600', rate: '6.8' },
  },
];

export const DEFAULT_DEBT_EXAMPLES: DebtExamples = {
  balance: '$5,000',
  payment: '$150',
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

/** What readDebtForm (and the forms around it) says is missing; DebtFields outlines that box. */
export const DEBT_FORM_ERRORS = {
  name: 'Give this debt a name, like “Car loan”.',
  balance: 'Add how much is left to pay.',
  payment: 'Add the monthly payment.',
  rate: 'Interest should be a percent between 0 and 100, like 4.9.',
  nextDue: 'Pick the next due date on the calendar.',
} as const;

/** Turn the form into a debt, or explain what to fix. */
export function readDebtForm(form: DebtFormState): { debt: DebtInput } | { error: string } {
  const name = form.name.trim();
  if (!name) return { error: DEBT_FORM_ERRORS.name };
  if (!form.balanceCents) return { error: DEBT_FORM_ERRORS.balance };
  const rate = form.rate.trim() === '' ? undefined : Number(form.rate.replace('%', ''));
  if (rate !== undefined && (!Number.isFinite(rate) || rate < 0 || rate > 100)) {
    return { error: DEBT_FORM_ERRORS.rate };
  }
  if (!form.nextDue) return { error: DEBT_FORM_ERRORS.nextDue };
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
