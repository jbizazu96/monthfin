// MonthFin's plans on the server (Josue's choice, Dec 26, 2026: no free plan; a 2-week free
// trial through the store, then MonthFin $3.99, MonthFin Pro Single $5.99 or Couple $7.99):
// who has which plan and what happens when a Couple plan ends. Pure (no Firebase), so it can be
// tested. Same rules as src/lib/plans in the app (a separate package).

/** On since RevenueCat is in; off skips the Pro checks. Same as SUBSCRIPTIONS_LIVE in the app. */
export const PRO_LIVE = true;

/** Days the partner keeps Pro and the shared budget after the owner's Couple plan ends. */
export const COUPLE_GRACE_DAYS = 7;

/** basic: MonthFin Essential. single and couple: MonthFin Pro. */
export type ProPlanId = 'basic' | 'single' | 'couple';

/** What someone has today: a plan, or none (never subscribed, or the trial or plan ended). */
export type PlanNow = ProPlanId | 'none';

/** subscriptions/{uid}: written only by the server, from the store (RevenueCat). */
export interface OwnSubscription {
  plan: ProPlanId;
  billing: 'monthly' | 'yearly';
  /** The last day paid for, 'YYYY-MM-DD'. */
  expiresOn: string;
  willRenew: boolean;
  /** A store test purchase (TestFlight); counted apart on the admin dashboard. */
  sandbox?: boolean;
  /** Given by the team from the dashboard (Support → Give MonthFin Pro): no store, no money. */
  given?: boolean;
  /** In the store's free trial (2 weeks): nothing paid yet. */
  trial?: boolean;
}

/** households/{hid}.couple: the owner's Couple plan, so the partner's Pro can be checked. */
export interface HouseholdCouple {
  ownerId: string;
  expiresOn: string;
  /** Set once the "plan ended" emails went out for this expiresOn. */
  endNoticeFor?: string;
}

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

export function asSubscription(data: Record<string, unknown> | undefined): OwnSubscription | null {
  if (!data) return null;
  const plan =
    data.plan === 'basic' || data.plan === 'single' || data.plan === 'couple' ? data.plan : null;
  if (!plan || typeof data.expiresOn !== 'string' || !DAY_KEY.test(data.expiresOn)) return null;
  return {
    plan,
    billing: data.billing === 'monthly' ? 'monthly' : 'yearly',
    expiresOn: data.expiresOn,
    willRenew: data.willRenew === true,
    ...(data.given === true ? { given: true } : {}),
    ...(data.trial === true ? { trial: true } : {}),
    ...(data.sandbox === true ? { sandbox: true } : {}),
  };
}

export function asCouple(value: unknown): HouseholdCouple | null {
  if (!value || typeof value !== 'object') return null;
  const data = value as Record<string, unknown>;
  if (typeof data.ownerId !== 'string' || !data.ownerId) return null;
  if (typeof data.expiresOn !== 'string' || !DAY_KEY.test(data.expiresOn)) return null;
  return {
    ownerId: data.ownerId,
    expiresOn: data.expiresOn,
    ...(typeof data.endNoticeFor === 'string' ? { endNoticeFor: data.endNoticeFor } : {}),
  };
}

/** 'YYYY-MM-DD' plus some days (UTC calendar). */
export function addDaysToKey(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** The last day the partner keeps access after a Couple plan ends. */
export function graceEndsOn(couple: HouseholdCouple): string {
  return addDaysToKey(couple.expiresOn, COUPLE_GRACE_DAYS);
}

/**
 * The plan this person has today: their own (trial included), or their household owner's
 * Couple plan (through its grace days), whichever is more; 'none' without either.
 */
export function planNow(input: {
  uid: string;
  own: OwnSubscription | null;
  couple: HouseholdCouple | null;
  today: string;
}): PlanNow {
  const { uid, own, couple, today } = input;
  const mine = own && today <= own.expiresOn ? own.plan : 'none';
  const partners =
    couple && couple.ownerId !== uid && today <= graceEndsOn(couple) ? 'couple' : 'none';
  if (mine === 'none') return partners;
  return partners === 'couple' && mine === 'basic' ? 'couple' : mine;
}

/** Whether this person has MonthFin Pro today (Single or Couple, their own or their partner's). */
export function hasPro(input: Parameters<typeof planNow>[0]): boolean {
  const plan = planNow(input);
  return plan === 'single' || plan === 'couple';
}

/** Whether the owner pays for Couple today (needed to invite a partner). */
export function paysForCouple(own: OwnSubscription | null, today: string): boolean {
  return !!own && own.plan === 'couple' && today <= own.expiresOn;
}

/**
 * What the nightly job does with a household's Couple plan:
 * - none: still paid, or nothing to do.
 * - notify: it ended; email the partner and the owner once (partner keeps access for now).
 * - end: the grace days are over; the partner moves to their own free budget.
 */
export function coupleStep(couple: HouseholdCouple, today: string): 'none' | 'notify' | 'end' {
  if (today <= couple.expiresOn) return 'none';
  if (today > graceEndsOn(couple)) return 'end';
  return couple.endNoticeFor === couple.expiresOn ? 'none' : 'notify';
}

/** The subscription record to keep for someone, and the household copy for a Couple owner. */
export function coupleCopy(
  uid: string,
  own: OwnSubscription | null,
  isOwner: boolean,
): HouseholdCouple | null {
  if (!own || own.plan !== 'couple' || !isOwner) return null;
  return { ownerId: uid, expiresOn: own.expiresOn };
}

/** How long Support can give MonthFin Pro for, in months. */
export const GIFT_MONTHS = [1, 3, 6, 12] as const;

/**
 * MonthFin Pro given from the dashboard: the plan until the same day `months` later (the day
 * before, as the last day), never renewing. It is replaced by a real purchase.
 */
export function giftPlan(plan: ProPlanId, months: number, today: string): OwnSubscription {
  const end = new Date(`${today}T00:00:00Z`);
  const day = end.getUTCDate();
  end.setUTCDate(1);
  end.setUTCMonth(end.getUTCMonth() + months);
  const last = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(day, last));
  end.setUTCDate(end.getUTCDate() - 1);
  return {
    plan,
    billing: 'monthly',
    expiresOn: end.toISOString().slice(0, 10),
    willRenew: false,
    given: true,
  };
}

/**
 * The record to keep after reading RevenueCat: what the store says, or, when the store has
 * nothing current, a still-running plan the team gave (RevenueCat doesn't know about it).
 * A store test purchase (TestFlight, no money) never replaces a running gift: test purchases
 * renew every few minutes and would wipe it out.
 */
export function keepGiven(
  fromStore: OwnSubscription | null,
  saved: OwnSubscription | null,
  today: string,
): OwnSubscription | null {
  const storeCurrent = !!fromStore && fromStore.expiresOn >= today;
  const giftRunning = !!saved?.given && saved.expiresOn >= today;
  if (giftRunning && (!storeCurrent || fromStore?.sandbox === true)) return saved;
  return fromStore;
}
