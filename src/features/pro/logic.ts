import { formatDate, monthInText, parseDateKey } from '@/lib/money';
import { possessive, t, type TextKey } from '@/lib/i18n';
import { COACH_DAILY_LIMIT, coachFreeRule } from '@/lib/coach';
import { freeRuleText } from '@/features/coach/logic';
import type { MonthKey } from '@/types';
import {
  canSwitchToSingle,
  FREE_FEATURES,
  PRO_PLANS,
  upgradeOffer,
  type OwnSubscription,
  type ProAccess,
  type ProPlan,
  type ProPlanId,
} from '@/lib/plans';

/**
 * Why the MonthFin Pro sheet opened:
 * - coach: this month's free Coach questions are used up.
 * - upgrade: "Upgrade" in Profile (both plans).
 * - couple: inviting a partner, or "Upgrade to Couple" (only Couple).
 */
export type ProSheetReason =
  { kind: 'coach'; month: MonthKey } | { kind: 'upgrade' } | { kind: 'couple' };

/** The sheet's title and the line under it. */
export function proSheetText(reason: ProSheetReason): { title: string; message: string } {
  switch (reason.kind) {
    case 'coach':
      return {
        title: t('pro.keepGoing'),
        message:
          coachFreeRule().period === 'day'
            ? t('pro.keepGoingBodyToday', {
                free: coachFreeRule().limit,
                daily: COACH_DAILY_LIMIT,
              })
            : t('pro.keepGoingBody', {
                free: coachFreeRule().limit,
                month: monthInText(reason.month, 'MMMM'),
                daily: COACH_DAILY_LIMIT,
              }),
      };
    case 'couple':
      return { title: t('pro.together'), message: t('pro.togetherBody') };
    default:
      return { title: t('pro.getPro'), message: t('pro.getProBody') };
  }
}

/** The plans the sheet offers: only Couple when that's what they came for. */
export function sheetPlans(reason: ProSheetReason): readonly ProPlan[] {
  return reason.kind === 'couple' ? PRO_PLANS.filter((p) => p.id === 'couple') : PRO_PLANS;
}

/** The plan picked when the sheet opens. */
export function startingPlan(reason: ProSheetReason): ProPlanId {
  return reason.kind === 'couple' ? 'couple' : 'single';
}

/** The buy button. */
export function buyLabel(plan: ProPlan): string {
  return t('pro.continueWith', { plan: plan.name });
}

/** What the Your plan page shows for this person. */
export interface PlanView {
  /** "MonthFin Pro Single", "MonthFin Free". */
  name: string;
  /** The line under the name. */
  status: string;
  /** warning: a Couple plan that ended (amber). */
  tone: 'pro' | 'free' | 'warning';
  features: readonly TextKey[];
  /** Which sheet "Upgrade" opens, or no button. */
  upgrade: 'pro' | 'couple' | null;
  /** "Manage subscription" (their own store subscription). */
  manage: boolean;
  /** "Restore purchase" (not for a partner on someone else's plan). */
  restore: boolean;
  /** Couple owner with a partner in: why Single needs them removed first. */
  switchNote: string | null;
}

const longDate = (day: string) => formatDate(parseDateKey(day), t('dates.monthDayYear'));
const shortDate = (day: string) => formatDate(parseDateKey(day), t('dates.monthDay'));

export function planView(
  access: ProAccess,
  people: { ownerName: string; partnerName: string; memberCount: number },
): PlanView {
  const plan = PRO_PLANS.find((p) => p.id === access.plan);
  const owner = people.ownerName || t('pro.yourPartner');
  const partner = people.partnerName || t('pro.yourPartner');
  const free: PlanView = {
    name: t('pro.freeName'),
    status: t('pro.freeStatus', { rule: freeRuleText() }),
    tone: 'free',
    features: FREE_FEATURES,
    upgrade: 'pro',
    manage: false,
    restore: true,
    switchNote: null,
  };
  if (access.status === 'lapsed' && access.graceEndsOn) {
    return {
      ...free,
      status: t('pro.lapsedStatus', { partner, date: shortDate(access.graceEndsOn) }),
      tone: 'warning',
      upgrade: 'couple',
    };
  }
  if (!plan || !access.pro) return free;
  const name = t('pro.proName', { plan: plan.name });
  if (access.via === 'partner') {
    return {
      name,
      status:
        access.status === 'grace' && access.graceEndsOn
          ? t('pro.graceStatus', {
              whose: possessive(owner),
              date: shortDate(access.graceEndsOn),
            })
          : t('pro.included', { whose: possessive(owner) }),
      tone: access.status === 'grace' ? 'warning' : 'pro',
      features: plan.features,
      upgrade: null,
      manage: false,
      restore: false,
      switchNote: null,
    };
  }
  const ends = access.endsOn ? longDate(access.endsOn) : '';
  // A plan the team gave: no store, nothing to manage or restore.
  if (access.given) {
    return {
      name,
      status: t('pro.givenStatus', { date: ends }),
      tone: 'pro',
      features: plan.features,
      upgrade: upgradeOffer(access),
      manage: false,
      restore: false,
      switchNote: null,
    };
  }
  return {
    name,
    status: access.renews ? t('pro.renews', { date: ends }) : t('pro.cancelled', { date: ends }),
    tone: 'pro',
    features: plan.features,
    upgrade: upgradeOffer(access),
    manage: true,
    restore: true,
    switchNote:
      plan.id === 'couple' && !canSwitchToSingle(people.memberCount)
        ? t('pro.switchNote', { partner })
        : null,
  };
}

/** A calm card on Home about MonthFin Pro, when something needs the person's attention. */
export interface ProNotice {
  title: string;
  message: string;
  /** plan: the Your plan page. renew: the Couple sheet. manage: the store's subscriptions. */
  action: { label: string; kind: 'plan' | 'renew' | 'manage' };
}

/**
 * - The owner's Couple plan ended: the partner keeps Pro a few days (grace), the owner can renew.
 * - Someone paying for Single joined a partner's Couple plan: cancel theirs so they don't pay
 *   twice (we can't cancel it for them).
 */
export function proNotice(input: {
  uid: string;
  access: ProAccess;
  own: OwnSubscription | null;
  couple: { ownerId: string; expiresOn: string } | null;
  today: string;
  ownerName: string;
  partnerName: string;
}): ProNotice | null {
  const { uid, access, own, couple, today } = input;
  const owner = input.ownerName || t('pro.yourPartner');
  const partner = input.partnerName || t('pro.yourPartner');
  if (access.status === 'grace' && access.graceEndsOn) {
    return {
      title: t('pro.graceTitle', { whose: possessive(owner) }),
      message: t('pro.graceBody', { date: shortDate(access.graceEndsOn), owner }),
      action: { label: t('pro.seePlan'), kind: 'plan' },
    };
  }
  if (access.status === 'lapsed' && access.graceEndsOn) {
    return {
      title: t('pro.lapsedTitle'),
      message: t('pro.lapsedBody', { partner, date: shortDate(access.graceEndsOn) }),
      action: { label: t('pro.renewCouple'), kind: 'renew' },
    };
  }
  const onPartnersPlan = !!couple && couple.ownerId !== uid && today <= couple.expiresOn;
  if (onPartnersPlan && own && own.willRenew && today <= own.expiresOn) {
    return {
      title: t('pro.twiceTitle', { whose: possessive(owner) }),
      message: t('pro.twiceBody'),
      action: { label: t('pro.manage'), kind: 'manage' },
    };
  }
  return null;
}

/** Before deleting an account: a subscription that still renews keeps billing until cancelled. */
export function deleteWarning(access: ProAccess | undefined): boolean {
  return !!access && access.via === 'own' && access.pro && access.renews;
}
