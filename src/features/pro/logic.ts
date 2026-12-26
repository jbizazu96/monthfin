import { formatDate, monthInText, parseDateKey } from '@/lib/money';
import { possessive, t, type TextKey } from '@/lib/i18n';
import { COACH_DAILY_LIMIT, coachFreeRule } from '@/lib/coach';
import type { MonthKey } from '@/types';
import {
  canSwitchToSingle,
  PRO_PLANS,
  TRIAL_DAYS,
  upgradeOffer,
  type OwnSubscription,
  type ProAccess,
  type ProPlan,
  type ProPlanId,
} from '@/lib/plans';

/**
 * Why the plans opened:
 * - start: the end of onboarding (every plan, with the free trial; no Not now).
 * - locked: no plan (the trial ended) and they tried to add or change something (every plan).
 * - coach: MonthFin Essential's Coach questions are used up (MonthFin Pro).
 * - upgrade: a MonthFin Pro feature, or "Upgrade" in Profile (MonthFin Pro).
 * - couple: inviting a partner, or "Upgrade to Couple" (only Couple).
 */
export type ProSheetReason =
  | { kind: 'start'; couple?: boolean }
  | { kind: 'locked' }
  | { kind: 'coach'; month: MonthKey }
  | { kind: 'upgrade' }
  | { kind: 'couple' };

/** The sheet's title and the line under it. `trial`: this store account still gets the trial. */
export function proSheetText(
  reason: ProSheetReason,
  trial: boolean = true,
): { title: string; message: string } {
  switch (reason.kind) {
    case 'start':
      return trial
        ? { title: t('pro.startTitle', { days: TRIAL_DAYS }), message: t('pro.startBody') }
        : { title: t('pro.pickTitle'), message: t('pro.pickBody') };
    case 'locked':
      return { title: t('pro.lockedTitle'), message: t('pro.lockedBody') };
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

/** Whether the sheet offers MonthFin Essential too (someone with no plan yet). */
export function offersEveryPlan(reason: ProSheetReason): boolean {
  return reason.kind === 'start' || reason.kind === 'locked';
}

/**
 * The plans the sheet offers: every plan to someone without one, only Couple when that's what
 * they came for, else MonthFin Pro (Single and Couple).
 */
export function sheetPlans(reason: ProSheetReason): readonly ProPlan[] {
  if (reason.kind === 'couple') return PRO_PLANS.filter((p) => p.id === 'couple');
  return offersEveryPlan(reason) ? PRO_PLANS : PRO_PLANS.filter((p) => p.pro);
}

/** The plan picked when the sheet opens. */
export function startingPlan(reason: ProSheetReason): ProPlanId {
  if (reason.kind === 'start' && reason.couple) return 'couple';
  return reason.kind === 'couple' ? 'couple' : 'single';
}

/** The buy button: the free trial while this store account still gets it. */
export function buyLabel(plan: ProPlan, trial: boolean = false): string {
  return trial
    ? t('pro.startTrial', { days: TRIAL_DAYS })
    : t('pro.continueWith', { plan: plan.name });
}

/** What the Your plan page shows for this person. */
export interface PlanView {
  /** "MonthFin Pro Single", "MonthFin", "No plan". */
  name: string;
  /** The line under the name. */
  status: string;
  /** warning: no plan, or a Couple plan that ended (amber). */
  tone: 'pro' | 'free' | 'warning';
  features: readonly TextKey[];
  /** Which plans "Upgrade" / "Choose a plan" opens, or no button. */
  upgrade: 'all' | 'pro' | 'couple' | null;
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
    name: t('pro.noPlanName'),
    status: t('pro.noPlanStatus'),
    tone: 'warning',
    features: [],
    upgrade: 'all',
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
  if (!plan || !access.hasPlan) return free;
  const name = plan.pro ? t('pro.proName', { plan: plan.name }) : t('pro.basicName');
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
    status: access.trial
      ? access.renews
        ? t('pro.trialRenews', { date: ends })
        : t('pro.trialCancelled', { date: ends })
      : access.renews
        ? t('pro.renews', { date: ends })
        : t('pro.cancelled', { date: ends }),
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
  return !!access && access.via === 'own' && access.hasPlan && access.renews && !access.given;
}
