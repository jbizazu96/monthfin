import type { Cents, DateKey, HouseholdAudience, MonthKey, ReminderSettings } from '@/types';

// What the person fills in during onboarding. Kept in memory until "Go to Home",
// then written to Firestore in one batch (see commit.ts), so going back and forth
// between steps never creates duplicates.

/** How often pay comes. Pay amounts can change, so the amount is only an estimate. */
export type IncomeFrequency = 'weekly' | 'biweekly' | 'monthly';

export interface IncomeDraft {
  key: string;
  who: string;
  /** True for the default cards (you, partner); false for "other income" cards. */
  fixedName: boolean;
  /** Whose paycheck a default card is, so it can be renamed or dropped when the pick changes. */
  role?: 'me' | 'partner';
  /** Estimated pay per paycheck. The real amount is asked for on each payday. */
  amountCents: Cents | null;
  frequency: IncomeFrequency;
  /** The most recent payday; future paydays are predicted from it. */
  lastPaid: DateKey;
}

export interface DebtDraft {
  key: string;
  name: string;
  type: 'debt' | 'credit_card';
  balanceCents: Cents;
  minPaymentCents: Cents;
  /** Yearly interest as a percent, e.g. 4.9. */
  interestRate?: number;
  /** Day of the month the payment is due (1-31), from the next due date. */
  dueDay: number;
  /** The next due date the person picked on the calendar. */
  nextDue: DateKey;
}

export interface CategoryDraft {
  key: string;
  /** Short name used everywhere in the app ("Food"). */
  name: string;
  /** Longer label on the budget step ("Food and groceries"). */
  label: string;
  icon: string;
  checked: boolean;
  plannedCents: Cents | null;
  /** Shown as a quick button in Quick add. */
  quick: boolean;
  /** Example amount shown in the empty money box, e.g. "$500". */
  example?: string;
  /**
   * Rent: one fixed payment a month, so the budget step asks when it's due (optional) and it
   * becomes a monthly bill too, with the planned amount. Nobody types it twice.
   */
  bill?: boolean;
  /** The next due date picked for a `bill` category, or null when skipped. */
  dueNext?: DateKey | null;
}

/** 'save' builds up savings; 'pay_off' tracks paying a debt down to zero. */
export type GoalKind = 'save' | 'pay_off';

export interface GoalDraft {
  key: string;
  kind: GoalKind;
  name: string;
  targetCents: Cents | null;
  targetMonth: MonthKey;
  /** For "Pay off a debt": which debt (DebtDraft.key). */
  debtKey?: string;
}

/** Partner and children names, from "Who's in your household?". */
export interface PeopleDraft {
  partnerName: string;
  children: string[];
}

export interface OnboardingDraft {
  /** The latest pick on "Who is this budget for?" (the household doc may lag a moment). */
  audience: HouseholdAudience | null;
  /** null until the people step is answered in this session (then the household doc has it). */
  people: PeopleDraft | null;
  incomes: IncomeDraft[];
  debts: DebtDraft[];
  categories: CategoryDraft[];
  goals: GoalDraft[];
  reminders: ReminderSettings & { enabled: boolean };
}

let counter = 0;
/** Local keys for list items (not Firestore ids). */
export function newKey(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
}

/** The spending most households have; people add anything else themselves on the budget step. */
const category = (
  name: string,
  label: string,
  icon: string,
  example: string,
  quick: boolean,
  bill = false,
): Omit<CategoryDraft, 'key'> => ({
  name,
  label,
  icon,
  example,
  quick,
  checked: true,
  plannedCents: null,
  ...(bill ? { bill: true, dueNext: null } : {}),
});

export const DEFAULT_CATEGORIES: Omit<CategoryDraft, 'key'>[] = [
  category('Rent', 'Rent or mortgage', 'house', '$1,200', false, true),
  category('Food', 'Food and groceries', 'shopping-cart', '$500', true),
  category('Bills', 'Utilities and phone', 'plug', '$250', false),
  category('Car', 'Car and gas', 'car', '$250', true),
  category('Eating out', 'Eating out', 'utensils', '$150', true),
  category('Misc', 'Miscellaneous', 'shapes', '$150', true),
];

export const INCOME_CATEGORIES = [
  { name: 'Paycheck', icon: 'briefcase' },
  { name: 'Other income', icon: 'plus' },
] as const;
