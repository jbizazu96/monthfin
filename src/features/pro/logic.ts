import { formatMonth, parseDateKey } from '@/lib/money';
import { format } from 'date-fns';
import { COACH_DAILY_LIMIT, COACH_FREE_QUESTIONS } from '@/lib/coach';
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
        title: 'Keep the conversation going',
        message: `You’ve used your ${COACH_FREE_QUESTIONS} free questions for ${formatMonth(reason.month, 'MMMM')}. Pick a plan for up to ${COACH_DAILY_LIMIT} questions a day.`,
      };
    case 'couple':
      return {
        title: 'Budget together with Couple',
        message:
          'Invite your partner to one shared budget. You both get MonthFin Pro, each with your own login.',
      };
    default:
      return {
        title: 'Get MonthFin Pro',
        message: `More Coach, charts, and a report of your month. Your budgeting stays free.`,
      };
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
  return `Continue with ${plan.name}`;
}

/** What the Your plan page shows for this person. */
export interface PlanView {
  /** "MonthFin Pro Single", "MonthFin Free". */
  name: string;
  /** The line under the name. */
  status: string;
  /** warning: a Couple plan that ended (amber). */
  tone: 'pro' | 'free' | 'warning';
  features: readonly string[];
  /** Which sheet "Upgrade" opens, or no button. */
  upgrade: 'pro' | 'couple' | null;
  /** "Manage subscription" (their own store subscription). */
  manage: boolean;
  /** "Restore purchase" (not for a partner on someone else's plan). */
  restore: boolean;
  /** Couple owner with a partner in: why Single needs them removed first. */
  switchNote: string | null;
}

const longDate = (day: string) => format(parseDateKey(day), 'MMM d, yyyy');
const shortDate = (day: string) => format(parseDateKey(day), 'MMM d');

export function planView(
  access: ProAccess,
  people: { ownerName: string; partnerName: string; memberCount: number },
): PlanView {
  const plan = PRO_PLANS.find((p) => p.id === access.plan);
  const owner = people.ownerName || 'Your partner';
  const partner = people.partnerName || 'Your partner';
  const free: PlanView = {
    name: 'MonthFin Free',
    status: 'Your budgeting is free. Coach answers 3 questions a month.',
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
      status: `Your Couple plan has ended. ${partner} keeps your shared budget until ${shortDate(access.graceEndsOn)}. Renew to keep budgeting together.`,
      tone: 'warning',
      upgrade: 'couple',
    };
  }
  if (!plan || !access.pro) return free;
  const name = `MonthFin Pro ${plan.name}`;
  if (access.via === 'partner') {
    return {
      name,
      status:
        access.status === 'grace' && access.graceEndsOn
          ? `${owner}’s Couple plan has ended. You keep MonthFin Pro and your shared budget until ${shortDate(access.graceEndsOn)}.`
          : `Included with ${owner}’s Couple plan.`,
      tone: access.status === 'grace' ? 'warning' : 'pro',
      features: plan.features,
      upgrade: null,
      manage: false,
      restore: false,
      switchNote: null,
    };
  }
  const ends = access.endsOn ? longDate(access.endsOn) : '';
  return {
    name,
    status: access.renews ? `Renews ${ends}.` : `Cancelled. MonthFin Pro stays on until ${ends}.`,
    tone: 'pro',
    features: plan.features,
    upgrade: upgradeOffer(access),
    manage: true,
    restore: true,
    switchNote:
      plan.id === 'couple' && !canSwitchToSingle(people.memberCount)
        ? `To switch to Single, remove ${partner} first in Household members.`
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
  const owner = input.ownerName || 'Your partner';
  const partner = input.partnerName || 'Your partner';
  if (access.status === 'grace' && access.graceEndsOn) {
    return {
      title: `${owner}’s Couple plan has ended`,
      message: `You keep MonthFin Pro and your shared budget until ${shortDate(access.graceEndsOn)}. If ${owner} renews, nothing changes.`,
      action: { label: 'See your plan', kind: 'plan' },
    };
  }
  if (access.status === 'lapsed' && access.graceEndsOn) {
    return {
      title: 'Your Couple plan has ended',
      message: `${partner} keeps your shared budget until ${shortDate(access.graceEndsOn)}. Renew Couple to keep budgeting together.`,
      action: { label: 'Renew Couple', kind: 'renew' },
    };
  }
  const onPartnersPlan = !!couple && couple.ownerId !== uid && today <= couple.expiresOn;
  if (onPartnersPlan && own && own.willRenew && today <= own.expiresOn) {
    return {
      title: `You’re on ${owner}’s Couple plan`,
      message:
        'Your own MonthFin Pro plan still renews. Cancel it in the App Store or Google Play so you don’t pay twice.',
      action: { label: 'Manage subscription', kind: 'manage' },
    };
  }
  return null;
}

/** Before deleting an account: a subscription that still renews keeps billing until cancelled. */
export function deleteWarning(access: ProAccess | undefined): boolean {
  return !!access && access.via === 'own' && access.pro && access.renews;
}
