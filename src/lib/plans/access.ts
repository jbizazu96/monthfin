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
}

/** The owner's Couple plan, copied onto the household so the partner can read it. */
export interface HouseholdCouple {
  ownerId: string;
  expiresOn: DateKey;
}

/**
 * - free: never paid, or paid long ago.
 * - active: Pro now.
 * - grace: the owner's Couple plan ended; the partner keeps Pro until graceEndsOn.
 * - lapsed: the owner, whose Couple plan ended; their partner leaves on graceEndsOn.
 * - ended: the partner, after the grace days: they continue on their own free budget.
 */
export type ProStatus = 'free' | 'active' | 'grace' | 'lapsed' | 'ended';

export interface ProAccess {
  plan: 'free' | ProPlanId;
  pro: boolean;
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
  plan: 'free',
  pro: false,
  status: 'free',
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
  if (own && today <= own.expiresOn) {
    return {
      plan: own.plan,
      pro: true,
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
    return { ...FREE, plan: 'couple', pro: true, status: 'active', via: 'partner' };
  }
  if (today <= graceEndsOn) {
    return { ...FREE, plan: 'couple', pro: true, status: 'grace', via: 'partner', graceEndsOn };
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
 * Which upgrade to offer: both plans to someone free, Couple to a Single subscriber, nothing
 * to Couple (they have it all, or it's their partner's to manage).
 */
export function upgradeOffer(access: ProAccess): 'pro' | 'couple' | null {
  if (!access.pro) return 'pro';
  return access.plan === 'single' ? 'couple' : null;
}

/**
 * Whether a Pro feature (Coach charts, the PDF report, 12 months of look-back) is open:
 * always while subscriptions aren't live yet, then only with Pro.
 */
export function hasProFeature(access: ProAccess, live: boolean): boolean {
  return !live || access.pro;
}
