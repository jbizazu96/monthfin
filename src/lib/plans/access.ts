import { addDays, format, parseISO } from 'date-fns';

import type { DateKey } from '@/types';

import { COUPLE_GRACE_DAYS, FREE_PEOPLE, type Billing, type ProPlanId } from './constants';

/**
 * A person's own subscription, as the server keeps it from the store (only a Cloud Function
 * writes it). `expiresOn` is the last day paid for; the store moves it forward at each renewal.
 */
export interface OwnSubscription {
  plan: ProPlanId;
  billing: Billing;
  expiresOn: DateKey;
  /** False once they cancelled in the store: Pro lasts until expiresOn, then stops. */
  willRenew: boolean;
  /** Given by the MonthFin team (dashboard), not bought: nothing to manage in the store. */
  given?: boolean;
  /** In the store's free trial: it turns into the paid plan on expiresOn unless cancelled. */
  trial?: boolean;
}

/** The owner's Couple plan, copied onto the household so the partner can read it. */
export interface HouseholdCouple {
  ownerId: string;
  expiresOn: DateKey;
}

/**
 * - none: no plan (never started the trial, or the plan ended): MonthFin is read only.
 * - active: a plan now (the trial included).
 * - grace: the owner's Couple plan ended; the partner keeps Pro until graceEndsOn.
 * - lapsed: the owner, whose Couple plan ended; their partner leaves on graceEndsOn.
 * - ended: the partner, after the grace days: they continue on their own budget (with a plan).
 */
export type ProStatus = 'none' | 'active' | 'grace' | 'lapsed' | 'ended';

export interface ProAccess {
  plan: 'none' | ProPlanId;
  /** MonthFin Pro (Single or Couple): charts, the report, all history, 30 Coach questions a day. */
  pro: boolean;
  /** Any plan, the trial included: they can add and change things. False: read only. */
  hasPlan: boolean;
  /** active and own: in the store's free trial. */
  trial: boolean;
  status: ProStatus;
  /** own: they pay. partner: the household owner's Couple plan. */
  via: 'own' | 'partner' | null;
  /** grace and lapsed: the last day the partner keeps access. */
  graceEndsOn: DateKey | null;
  /** active and own: the store renews it (false after cancelling). */
  renews: boolean;
  /** active and own: the last day paid for (renews then, or ends then if cancelled). */
  endsOn: DateKey | null;
  /** active and own: given by the MonthFin team, not bought. */
  given: boolean;
}

const FREE: ProAccess = {
  plan: 'none',
  pro: false,
  hasPlan: false,
  trial: false,
  status: 'none',
  via: null,
  graceEndsOn: null,
  renews: false,
  endsOn: null,
  given: false,
};

function plusDays(day: DateKey, days: number): DateKey {
  return format(addDays(parseISO(day), days), 'yyyy-MM-dd');
}

/** Who has Pro, from their own subscription and their household's Couple plan. */
export function proAccess(input: {
  uid: string;
  own: OwnSubscription | null;
  couple: HouseholdCouple | null;
  today: DateKey;
}): ProAccess {
  const { uid, own, couple, today } = input;
  const partnerCoupleOn = !!couple && couple.ownerId !== uid && today <= couple.expiresOn;
  // A partner's Couple plan beats their own Essential plan (it gives Pro).
  if (own && today <= own.expiresOn && !(own.plan === 'basic' && partnerCoupleOn)) {
    return {
      plan: own.plan,
      pro: own.plan !== 'basic',
      hasPlan: true,
      trial: own.trial === true,
      status: 'active',
      via: 'own',
      graceEndsOn: null,
      renews: own.willRenew,
      endsOn: own.expiresOn,
      given: own.given === true,
    };
  }
  if (!couple) return FREE;
  const graceEndsOn = plusDays(couple.expiresOn, COUPLE_GRACE_DAYS);
  if (couple.ownerId === uid) {
    // The owner's own plan ended: no grace for them, but their partner stays a few days.
    return today <= graceEndsOn ? { ...FREE, status: 'lapsed', graceEndsOn } : FREE;
  }
  if (today <= couple.expiresOn) {
    return { ...FREE, plan: 'couple', pro: true, hasPlan: true, status: 'active', via: 'partner' };
  }
  if (today <= graceEndsOn) {
    return {
      ...FREE,
      plan: 'couple',
      pro: true,
      hasPlan: true,
      status: 'grace',
      via: 'partner',
      graceEndsOn,
    };
  }
  return { ...FREE, status: 'ended' };
}

/** Why someone can't invite a partner, or null when they can. */
export type InviteBlock = 'not-owner' | 'needs-couple' | 'full';

/** Only the owner, on their own Couple plan, with room for one more person. */
export function inviteBlock(
  access: ProAccess,
  isOwner: boolean,
  memberCount: number,
): InviteBlock | null {
  if (!isOwner) return 'not-owner';
  if (access.plan !== 'couple' || access.via !== 'own') return 'needs-couple';
  return memberCount >= 2 ? 'full' : null;
}

/** Couple to Single: the owner removes their partner first (Josue's rule). */
export function canSwitchToSingle(memberCount: number): boolean {
  return memberCount <= FREE_PEOPLE;
}

/**
 * Which plans to offer: every plan to someone without one, Single and Couple to the MonthFin
 * plan, Couple to a Single subscriber, nothing to Couple (they have it all, or it's their
 * partner's to manage).
 */
export function upgradeOffer(access: ProAccess): 'all' | 'pro' | 'couple' | null {
  if (!access.hasPlan) return 'all';
  if (!access.pro) return 'pro';
  return access.plan === 'single' ? 'couple' : null;
}

/**
 * Whether they can add and change things: any plan or the trial. Without one MonthFin is read
 * only (Josue's rule); `live` false (no store on this phone yet) keeps everything open.
 */
export function canWrite(access: ProAccess, live: boolean): boolean {
  return !live || access.hasPlan;
}

/**
 * Whether a Pro feature (Coach charts, the PDF report, 12 months of look-back) is open:
 * always while subscriptions aren't live yet, then only with Pro.
 */
export function hasProFeature(access: ProAccess, live: boolean): boolean {
  return !live || access.pro;
}
