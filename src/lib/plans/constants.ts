import type { TextKey } from '@/lib/i18n';

// MonthFin Pro (Josue's choices, Dec 2026): the free app is for one person; Single and Couple
// are paid. Prices here are the fallback until RevenueCat gives the store's own (local) prices.
// The Cloud Functions keep their own copy of the rules (a separate package).

/** The paid plans' family name, shown on the subscription screens. */
export const PRO_NAME = 'MonthFin Pro';

/**
 * On since RevenueCat is in (Dec 24, 2026): limits that need a subscription apply. Turned off,
 * buying shows "Coming soon" and every limit stays open.
 */
export const SUBSCRIPTIONS_LIVE = true;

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
  blurb: TextKey;
  monthlyCents: number;
  yearlyCents: number;
  /** The plan card's checked lines. */
  features: readonly TextKey[];
}

/** No free trial (Josue's rule): the 3 free Coach questions a month are the trial. */
export const PRO_PLANS: readonly ProPlan[] = [
  {
    id: 'single',
    name: 'Single',
    people: 1,
    blurb: 'pro.singleBlurb',
    monthlyCents: 499,
    yearlyCents: 3999,
    features: ['pro.fCoachDay', 'pro.fCharts', 'pro.fLookBack', 'pro.fAllHistory', 'pro.fReport'],
  },
  {
    id: 'couple',
    name: 'Couple',
    people: 2,
    blurb: 'pro.coupleBlurb',
    monthlyCents: 799,
    yearlyCents: 5999,
    features: ['pro.fCoachDayEach', 'pro.fShared', 'pro.fWho'],
  },
];

/** What MonthFin Free includes, for the Your plan page. */
export const FREE_FEATURES: readonly TextKey[] = [
  'pro.fWhole',
  'pro.fFreeHistory',
  'pro.fFreeCoach',
  'pro.fExport',
];
