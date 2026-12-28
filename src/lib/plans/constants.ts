import type { TextKey } from '@/lib/i18n';

// MonthFin's plans (Josue's choices, Dec 26, 2026): no free plan. Every plan starts with a
// 2-week free trial (Apple's introductory offer, once per store account); after it, without a
// plan, MonthFin is read only. MonthFin (one person) and MonthFin Pro Single and Couple.
// Prices here are the fallback until RevenueCat gives the store's own (local) prices.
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

/** Days of the free trial every plan starts with (the store's introductory offer). */
export const TRIAL_DAYS = 14;

/** People in a one-person budget (MonthFin and Pro Single). */
export const FREE_PEOPLE = 1;

/** basic: MonthFin Essential; single and couple: MonthFin Pro. */
export type ProPlanId = 'basic' | 'single' | 'couple';
export type Billing = 'monthly' | 'yearly';

export interface ProPlan {
  id: ProPlanId;
  name: string;
  /** MonthFin Pro (Single, Couple): Pro features. False for MonthFin Essential. */
  pro: boolean;
  people: number;
  /** Under the name on the plan card. */
  blurb: TextKey;
  monthlyCents: number;
  yearlyCents: number;
  /** The plan card's checked lines. */
  features: readonly TextKey[];
}

/** Every plan, cheapest first. Each starts with the free trial. */
export const PRO_PLANS: readonly ProPlan[] = [
  {
    id: 'basic',
    name: 'Essential',
    pro: false,
    people: 1,
    blurb: 'pro.basicBlurb',
    monthlyCents: 399,
    yearlyCents: 2999,
    features: ['pro.fWhole', 'pro.fCoachMonth', 'pro.fFreeHistory', 'pro.fExport'],
  },
  {
    id: 'single',
    name: 'Pro Single',
    pro: true,
    people: 1,
    blurb: 'pro.singleBlurb',
    monthlyCents: 599,
    yearlyCents: 4499,
    features: [
      'pro.fCoachPro',
      'pro.fCharts',
      'pro.fLookBack',
      'pro.fAllHistory',
      'pro.fReport',
      'pro.fYearReview',
    ],
  },
  {
    id: 'couple',
    name: 'Pro Couple',
    pro: true,
    people: 2,
    blurb: 'pro.coupleBlurb',
    monthlyCents: 799,
    yearlyCents: 5999,
    features: ['pro.fCoachProEach', 'pro.fShared', 'pro.fWho'],
  },
];
