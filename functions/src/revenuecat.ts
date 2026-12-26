// RevenueCat on the server: which people a webhook event is about, and the MonthFin Pro record
// to keep for them, read from RevenueCat's own subscriber record. Pure (no Firebase), tested.
// Product ids and the entitlement are the same as src/lib/purchases/logic.ts in the app.
import { timingSafeEqual } from 'node:crypto';

import type { OwnSubscription, ProPlanId } from './plans';

/**
 * RevenueCat's entitlements: `monthfin` is on all six products (Dec 26, 2026); `monthfin_pro`
 * only on the four MonthFin Pro ones (from before). The plan comes from the product id.
 */
export const ENTITLEMENT_IDS = ['monthfin', 'monthfin_pro'];

export const PRODUCT_IDS: Record<string, { plan: ProPlanId; billing: 'monthly' | 'yearly' }> = {
  monthfin_basic_monthly: { plan: 'basic', billing: 'monthly' },
  monthfin_basic_yearly: { plan: 'basic', billing: 'yearly' },
  monthfin_pro_single_monthly: { plan: 'single', billing: 'monthly' },
  monthfin_pro_single_yearly: { plan: 'single', billing: 'yearly' },
  monthfin_pro_couple_monthly: { plan: 'couple', billing: 'monthly' },
  monthfin_pro_couple_yearly: { plan: 'couple', billing: 'yearly' },
};

/** The plan a store product id stands for (Google adds ":base-plan"), or null. */
export function planForProduct(
  productId: unknown,
): { plan: ProPlanId; billing: 'monthly' | 'yearly' } | null {
  if (typeof productId !== 'string') return null;
  return PRODUCT_IDS[productId.split(':')[0]] ?? null;
}

/**
 * Whether the webhook's Authorization header is the secret set in RevenueCat. RevenueCat sends
 * the value as typed there; "Bearer <secret>" is accepted too.
 */
export function webhookAuthValid(header: string, secret: string): boolean {
  if (!secret) return false;
  const given = header.startsWith('Bearer ') ? header.slice(7) : header;
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** A Firebase uid as RevenueCat knows it (anonymous RevenueCat ids are skipped). */
function isUid(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= 128 &&
    !value.startsWith('$RCAnonymousID:') &&
    !value.includes('/')
  );
}

/** Every person a webhook event touches (a transfer moves a purchase from one to another). */
export function eventUids(event: unknown): string[] {
  if (!event || typeof event !== 'object') return [];
  const data = event as Record<string, unknown>;
  const found: unknown[] = [data.app_user_id, data.original_app_user_id];
  for (const key of ['aliases', 'transferred_from', 'transferred_to']) {
    const list = data[key];
    if (Array.isArray(list)) found.push(...list);
  }
  return [...new Set(found.filter(isUid))];
}

/** 'YYYY-MM-DD' (UTC) of a RevenueCat date, or null. */
function dayOf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString().slice(0, 10);
}

/**
 * The MonthFin Pro record for someone, from RevenueCat's subscriber (GET /v1/subscribers/{id}),
 * or null when they never had it (or it was taken back). An ended plan is still returned, with
 * its last day, so the app and the Couple grace days know when it ended.
 */
export function subscriptionFromSubscriber(
  subscriber: unknown,
  nowMs: number,
): OwnSubscription | null {
  if (!subscriber || typeof subscriber !== 'object') return null;
  const data = subscriber as Record<string, unknown>;
  const entitlements = (data.entitlements ?? {}) as Record<string, unknown>;
  // The one that lasts longest (both name the same product when it is a MonthFin Pro one).
  const entitlement = ENTITLEMENT_IDS.map(
    (id) => entitlements[id] as Record<string, unknown> | undefined,
  )
    .filter((e): e is Record<string, unknown> => !!e)
    .sort((a, b) => String(b.expires_date ?? '').localeCompare(String(a.expires_date ?? '')))[0];
  if (!entitlement) return null;
  const product = planForProduct(entitlement.product_identifier);
  const expiresOn = dayOf(entitlement.expires_date);
  if (!product || !expiresOn) return null;
  const subscriptions = (data.subscriptions ?? {}) as Record<string, unknown>;
  const sub = subscriptions[String(entitlement.product_identifier)] as
    Record<string, unknown> | undefined;
  const stillOn = Date.parse(String(entitlement.expires_date)) > nowMs;
  const cancelled = !!sub?.unsubscribe_detected_at || !!sub?.refunded_at;
  return {
    plan: product.plan,
    billing: product.billing,
    expiresOn,
    willRenew: stillOn && !cancelled,
    // A store test purchase (TestFlight, sandbox): kept apart on the dashboard.
    ...(sub?.is_sandbox === true ? { sandbox: true } : {}),
    // The 2-week free trial: nothing paid yet.
    ...(sub?.period_type === 'trial' && stillOn ? { trial: true } : {}),
  };
}
