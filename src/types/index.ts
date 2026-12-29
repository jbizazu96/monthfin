// Shared types that match the Firestore data model in CLAUDE.md.
// All money is integer cents. Months are 'YYYY-MM', dates are 'YYYY-MM-DD' (household local time).

export type Cents = number;
export type MonthKey = string; // 'YYYY-MM'
export type DateKey = string; // 'YYYY-MM-DD'

export type EntryType =
  | 'expense'
  | 'income'
  | 'debt_payment'
  | 'savings_deposit'
  | 'savings_withdrawal'
  | 'new_debt'
  | 'adjustment'
  /** Money left from last month, carried into this one: adds to money left, never income. */
  | 'carry_over';

export const ENTRY_TYPES: readonly EntryType[] = [
  'expense',
  'income',
  'debt_payment',
  'savings_deposit',
  'savings_withdrawal',
  'new_debt',
  'adjustment',
  'carry_over',
];

export type Frequency = 'weekly' | 'biweekly' | 'monthly' | 'yearly';

/** Who the budget is for (onboarding screen 3). */
/** Just me or Couple. Family is no longer offered (MonthFin Pro); old ones read as couple. */
export type HouseholdAudience = 'solo' | 'couple';

export type MemberRole = 'owner' | 'member';

/** The app's languages (English and French, as in France). */
export type Language = 'en' | 'fr';

export interface UserProfile {
  /** First name, shown in greetings and next to entries ("Josue"). */
  name: string;
  /** May be empty (for example, Apple sign-in when the person hides their name). */
  lastName: string;
  email: string;
  householdId: string | null;
  /** Set when this person finishes onboarding (or joins a household that already did). */
  onboardedAt: Date | null;
  createdAt: Date | null;
  /** When this person agreed in Meet Coach; null until then (nothing goes to Coach before). */
  coachConsentAt: Date | null;
  /** When Coach's long first welcome was shown; null until then (then a short welcome back). */
  coachWelcomedAt?: Date | null;
  /** The language picked in Your account; null = follow the phone's language. */
  language: Language | null;
  /** The phone's language (kept by LanguageSync), so the server writes emails in it. */
  phoneLanguage?: Language;
  /** The app version and phone model (kept by DeviceSync), for support. */
  device?: DeviceInfo;
  /** Left when the owner removed this person, or their Couple plan ended; null otherwise. */
  removedFrom: RemovedFrom | null;
}

/** The app version and phone, as the admin dashboard's Support page shows them. */
export interface DeviceInfo {
  app: string;
  platform: 'ios' | 'android';
  os: string;
  model: string;
}

/** Which household the person was removed from, and who to ask for a new code. */
export interface RemovedFrom {
  householdName: string;
  ownerName: string;
  at: Date | null;
  /** removed: the owner removed them. plan-ended: the owner's Couple plan ended (7 days ago). */
  reason: 'removed' | 'plan-ended';
}

export interface Household {
  id: string;
  name: string;
  ownerId: string;
  memberIds: string[];
  members: Record<string, { name: string; role: MemberRole }>;
  audience: HouseholdAudience;
  /** Couple: the partner's first name, used before they join ("Maria's paycheck"). */
  partnerName: string;
  /** Children's first names (optional labels). */
  children: string[];
  currency: 'USD';
  createdAt: Date | null;
  /** The owner's MonthFin Pro Couple plan (written only by the server), so the partner has Pro. */
  couple: { ownerId: string; expiresOn: DateKey } | null;
}

export interface Category {
  id: string;
  name: string;
  kind: 'expense' | 'income';
  icon: string;
  order: number;
  quick: boolean;
  archived: boolean;
}

export interface Budget {
  id: MonthKey;
  plannedCents: Record<string, Cents>;
}

export type AccountType = 'debt' | 'credit_card' | 'savings';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  openingBalanceCents: Cents;
  openedOn: DateKey;
  /** Yearly interest rate as a percent, e.g. 4.9 means 4.9% APR. */
  interestRate?: number;
  minPaymentCents?: Cents;
}

export interface Entry {
  id: string;
  type: EntryType;
  amountCents: Cents;
  date: DateKey;
  month: MonthKey;
  categoryId?: string;
  accountId?: string;
  memberId: string;
  note?: string;
  /** The bill or repeating payment this entry paid (set by "Paid" and by debt payments). */
  recurringId?: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

/** Entry fields a recurring item copies into each new entry. */
export type EntryTemplate = Pick<
  Entry,
  'type' | 'amountCents' | 'categoryId' | 'accountId' | 'memberId' | 'note'
>;

export interface RecurringItem {
  id: string;
  /** Shown in the bills list, e.g. "Rent" or "Josue's paycheck". */
  name: string;
  template: EntryTemplate;
  frequency: Frequency;
  dueDay?: number;
  nextDate: DateKey;
  remind: boolean;
  /**
   * True when the amount is a guess (paychecks): on the day it is due, the app asks for the
   * real amount and date and records that instead.
   */
  estimate?: boolean;
}

export type GoalType = 'save' | 'pay_off';

/** Big purchase planner: what kind of thing it is. */
/** Debt payoff plan: which debt gets the extra money first. */
export type DebtStrategy = 'snowball' | 'avalanche';

/**
 * households/{hid}/debtPlan/current: the chosen payoff plan. The order is computed from the
 * debts, never stored. `startedOn` lets payments of debts paid off since then roll over.
 */
export interface DebtPlan {
  strategy: DebtStrategy;
  extraCents: Cents;
  startedOn: DateKey;
}

export type PurchaseKind = 'car' | 'home' | 'home_repair' | 'trip' | 'furniture' | 'other';
/** Cash: save the whole price. Loan: borrow all of it. Mix: save a down payment, borrow the rest. */
export type PurchasePay = 'cash' | 'loan' | 'mix';

/** A savings goal made by the Big purchase planner keeps the plan behind it. */
export interface PurchasePlan {
  kind: PurchaseKind;
  priceCents: Cents;
  pay: PurchasePay;
  /** Mix: the part saved up front. */
  downPaymentCents: Cents;
  /** Loan and Mix: yearly rate in basis points (6.9% is 690). */
  rateBps: number;
  termMonths: number;
  /** New monthly costs once bought (insurance, gas...), an estimate. */
  runningCents: Cents;
  /** Home: the rent or mortgage paid now, which stops after moving (free for the new costs). */
  freedCents?: Cents;
}

export interface Goal {
  id: string;
  name: string;
  type: GoalType;
  targetCents: Cents;
  targetDate: MonthKey;
  /**
   * Savings goals: the month saving starts (asked when the goal is made, Josue's rule). Before
   * it nothing is due; goals made before it was asked have none and count as started.
   */
  startMonth?: MonthKey;
  accountId?: string;
  /** What they plan to put in each month (savings goals); "on track" compares the pace to it. */
  monthlyCents?: Cents;
  /** Goals made by the Big purchase planner (type 'save'). */
  purchase?: PurchasePlan;
}

/** households/{hid}/months/{YYYY-MM}: kept in step with entries by batched increments. */
export interface MonthSummary {
  incomeCents: Cents;
  /** Expenses only. Debt payments are tracked in debtPaidCents. */
  spentCents: Cents;
  savedCents: Cents;
  debtPaidCents: Cents;
  newDebtCents: Cents;
  /** Money carried over from the month before (carry_over entries). Not income. */
  carriedCents?: Cents;
  byCategory: Record<string, Cents>;
  entryCount: number;
}

export interface ReminderSettings {
  daily: boolean;
  /** Daily reminder time, 24h. */
  dailyHour: number;
  dailyMinute: number;
  bills: boolean;
  /** How many days before a due date the bill reminder comes: 2, 3 or 5. */
  billDaysBefore: number;
  checkin: boolean;
  /** On payday: "Did your paycheck come in?" */
  paydays: boolean;
  /** On payday, also an email at 9 AM (from info@monthfin.com; confirmed addresses only). */
  paydayEmail: boolean;
  /** Month-end check-in, also as an email on the 28th at 7 PM (confirmed addresses only). */
  checkinEmail: boolean;
  /** A kudos email when they earn a win (goal halfway or reached, streaks...). */
  winsEmail: boolean;
  /** "Food is at 80% of December's plan", and again when it goes over. */
  budgetAlerts: boolean;
  /** A push notification when someone else in the household logs a big expense. */
  partner: boolean;
  /** What counts as "big" for partner activity. */
  partnerMinCents: Cents;
  /** No notifications between these hours (24h, local time); they wait until the end. */
  quiet: boolean;
  quietStartHour: number;
  quietEndHour: number;
  /** The phone's time zone, e.g. "America/Chicago", so the server knows the quiet hours. */
  timeZone: string;
}

/** coach/{uid}: this person's Coach counters. Written only by the askCoach function. */
export interface CoachState {
  plan: 'free' | 'pro';
  /** Free questions used in `freeMonth` (3 free ones a month). */
  freeUsed: number;
  /** The month `freeUsed` counts, 'YYYY-MM' ('' before the first question). */
  freeMonth: string;
  /** The day `dayCount` counts, 'YYYY-MM-DD' in the person's time zone. */
  dayKey: string;
  dayCount: number;
}

/** coach/{uid}/threads/{id}: one chat. Private to the person. */
export interface CoachThread {
  id: string;
  title: string;
  month: MonthKey;
  createdAt: Date | null;
  updatedAt: Date | null;
  messageCount: number;
}

/** coach/{uid}/threads/{threadId}/messages/{id} */
/** A bar chart Coach drew with an answer (numbers come from the summary; checked by askCoach). */
export interface CoachChart {
  /** bar (the default) or pie (only when the person asked for a pie). */
  kind: 'bar' | 'pie';
  title: string;
  bars: { label: string; amountCents: Cents; planCents: Cents | null }[];
}

/**
 * A MonthFin page Coach linked under an answer (checked by askCoach: only monthfin.com guides,
 * Help, Privacy Policy and Terms of Use). `title` is the guide's English card name.
 */
export interface CoachLink {
  id: string;
  kind: 'guide' | 'help' | 'privacy' | 'terms';
  title: string;
  url: string;
}

export interface CoachMessage {
  id: string;
  role: 'user' | 'coach';
  text: string;
  chart?: CoachChart;
  link?: CoachLink;
  createdAt: Date | null;
}
