import { t } from '@/lib/i18n';
import { formatMoney } from '@/lib/money/format';

import type { Billing, ProPlan } from './constants';

/**
 * A price from the store (RevenueCat), which is what Apple and Google require on screen.
 * `text` is already in the person's currency ("$39.99", "39,99 €"). Missing: our own prices.
 */
export interface StorePrice {
  cents: number;
  text: string;
}

/** What a plan card shows for one billing period. */
export interface PlanPrice {
  /** "$39.99" */
  price: string;
  /** "/year" or "/month" */
  per: string;
  /** Yearly only: "$3.33 a month". */
  perMonth: string | null;
  /** What one payment costs, in cents. */
  cents: number;
}

/** Whole percent a year paid at once saves over 12 monthly payments, rounded down (never oversold). */
export function yearlySavingPercent(monthlyCents: number, yearlyCents: number): number {
  if (monthlyCents <= 0) return 0;
  return Math.max(0, Math.floor((1 - yearlyCents / (monthlyCents * 12)) * 100));
}

/** The biggest saving of all plans, for "Save up to 37%". */
export function bestYearlySaving(plans: readonly ProPlan[]): number {
  return plans.reduce(
    (best, plan) => Math.max(best, yearlySavingPercent(plan.monthlyCents, plan.yearlyCents)),
    0,
  );
}

/** A plan's price for a billing period, from the store when known. */
export function planPrice(plan: ProPlan, billing: Billing, store?: StorePrice): PlanPrice {
  const cents = store?.cents ?? (billing === 'yearly' ? plan.yearlyCents : plan.monthlyCents);
  const price = store?.text ?? formatMoney(cents);
  if (billing === 'monthly') return { price, per: t('pro.perMonth'), perMonth: null, cents };
  // Rounded down to the cent, so "$3.33 a month" is never more than the real share.
  return {
    price,
    per: t('pro.perYear'),
    perMonth: t('pro.aMonth', { amount: formatMoney(Math.floor(cents / 12)) }),
    cents,
  };
}

/**
 * The small print under the buy button. `trialDays` > 0: the store account still gets the free
 * trial, so it says when billing starts and how not to be charged.
 */
export function billingNote(
  plan: ProPlan,
  billing: Billing,
  store?: StorePrice,
  trialDays: number = 0,
): string {
  const { price } = planPrice(plan, billing, store);
  const period = billing === 'yearly' ? t('pro.periodYear') : t('pro.periodMonth');
  return trialDays > 0
    ? t('pro.trialNote', { price, period, days: trialDays })
    : t('pro.billingNote', { price, period });
}
