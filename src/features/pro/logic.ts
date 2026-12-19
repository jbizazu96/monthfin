import { formatMonth } from '@/lib/money';
import { COACH_DAILY_LIMIT, COACH_FREE_QUESTIONS } from '@/lib/coach';
import type { MonthKey } from '@/types';
import { PRO_PLANS, type ProPlan, type ProPlanId } from '@/lib/plans';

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
