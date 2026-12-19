// MonthFin Pro (Josue's choices, Dec 2026): the free app is for one person; Single and Couple
// are paid. Prices here are the fallback until RevenueCat gives the store's own (local) prices.
// The Cloud Functions keep their own copy of the rules (a separate package).

/** The paid plans' family name, shown on the subscription screens. */
export const PRO_NAME = 'MonthFin Pro';

/**
 * Off until RevenueCat is in: the screens exist, but buying shows "Coming soon" and every
 * limit that needs a subscription stays open.
 */
export const SUBSCRIPTIONS_LIVE = false;

/**
 * After the owner's Couple plan ends, the partner keeps Pro and the shared budget this many
 * days (Josue's rule), then moves to their own free budget. Renewing in time changes nothing.
 */
export const COUPLE_GRACE_DAYS = 7;

/** People in a free budget. */
export const FREE_PEOPLE = 1;

export type ProPlanId = 'single' | 'couple';
export type Billing = 'monthly' | 'yearly';

export interface ProPlan {
  id: ProPlanId;
  name: string;
  people: number;
  /** Under the name on the plan card. */
  blurb: string;
  monthlyCents: number;
  yearlyCents: number;
  /** The plan card's checked lines. */
  features: readonly string[];
}

/** No free trial (Josue's rule): the 3 free Coach questions a month are the trial. */
export const PRO_PLANS: readonly ProPlan[] = [
  {
    id: 'single',
    name: 'Single',
    people: 1,
    blurb: 'For one person',
    monthlyCents: 499,
    yearlyCents: 3999,
    features: [
      '30 Coach questions a day',
      'Charts in Coach’s answers',
      'Coach looks back 12 months',
      'PDF monthly report',
    ],
  },
  {
    id: 'couple',
    name: 'Couple',
    people: 2,
    blurb: 'Everything in Single, for both',
    monthlyCents: 799,
    yearlyCents: 5999,
    features: [
      '30 Coach questions a day each',
      'Shared budget, debts and goals',
      'See who spent what, together or apart',
    ],
  },
];

/** What MonthFin Free includes, for the Your plan page. */
export const FREE_FEATURES: readonly string[] = [
  'Your whole budget: entries, bills, goals and planners',
  '3 Coach questions a month',
  'Export your entries (CSV)',
];
