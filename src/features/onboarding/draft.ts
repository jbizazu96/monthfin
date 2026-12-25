import { t, type TextKey } from '@/lib/i18n';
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
  /** Null until picked (nothing is picked for the person, Josue's rule). */
  frequency: IncomeFrequency | null;
  /** The most recent payday, picked on a calendar; future paydays are predicted from it. */
  lastPaid: DateKey | null;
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
  /** Example amount in cents, shown in the empty money box ("e.g. $500"). */
  example?: Cents;
  /**
   * Rent: one fixed payment a month, so the budget step asks when it's due (required) and it
   * becomes a monthly bill too, with the planned amount. Nobody types it twice.
   */
  bill?: boolean;
  /** The next due date picked for a `bill` category (required while it's checked). */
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
  /**
   * Savings goals: what is already put aside for it (required in onboarding, 0 is fine). It
   * becomes the goal's savings account's starting balance, and only the rest is saved monthly.
   */
  startCents?: Cents | null;
  /** Savings goals: the month saving starts (required, this month or later). */
  startMonth?: MonthKey;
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
  /** "I have no debts" tapped on the debts step (it needs a debt or this answer). */
  noDebts: boolean;
  categories: CategoryDraft[];
  goals: GoalDraft[];
  /** "I don't have a goal yet" tapped on the goals step (it needs a goal or this answer). */
  noGoals: boolean;
  /**
   * Debts whose "Pay off …" card was removed on the goals step (DebtDraft.key): they move back to
   * the ideas, so they can still be added.
   */
  skippedPayOffs: string[];
  reminders: ReminderSettings & { enabled: boolean };
}

let counter = 0;
/** Local keys for list items (not Firestore ids). */
export function newKey(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
}

const category = (
  name: TextKey,
  label: TextKey,
  icon: string,
  example: Cents,
  quick: boolean,
  bill = false,
): Omit<CategoryDraft, 'key'> => ({
  name: t(name),
  label: t(label),
  icon,
  example,
  quick,
  checked: true,
  plannedCents: null,
  ...(bill ? { bill: true, dueNext: null } : {}),
});

/**
 * The spending most households have; people add anything else themselves on the budget step.
 * Named in the person's language: the names are saved with the categories.
 */
export function defaultCategories(): Omit<CategoryDraft, 'key'>[] {
  return [
    category(
      'categories.defaults.rent',
      'categories.defaults.rentLabel',
      'house',
      120000,
      false,
      true,
    ),
    category(
      'categories.defaults.food',
      'categories.defaults.foodLabel',
      'shopping-cart',
      50000,
      true,
    ),
    category('categories.defaults.bills', 'categories.defaults.billsLabel', 'plug', 25000, false),
    category('categories.defaults.car', 'categories.defaults.carLabel', 'car', 25000, true),
    category(
      'categories.defaults.eatingOut',
      'categories.defaults.eatingOutLabel',
      'utensils',
      15000,
      true,
    ),
    category('categories.defaults.misc', 'categories.defaults.miscLabel', 'shapes', 15000, true),
  ];
}

/** The two income categories every household starts with, in the person's language. */
export function incomeCategories(): { name: string; icon: string }[] {
  return [
    { name: t('categories.defaults.paycheck'), icon: 'briefcase' },
    { name: t('categories.defaults.otherIncome'), icon: 'plus' },
  ];
}
