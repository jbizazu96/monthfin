import type { Cents } from '@/types';

/**
 * How much to put away each month to reach a goal: (target - saved) / monthsLeft, rounded up
 * to the cent so the goal is reached on time. With no months left, the whole gap is due now.
 */
export function goalPace(targetCents: Cents, savedCents: Cents, monthsLeft: number): Cents {
  const gap = Math.max(0, targetCents - savedCents);
  if (gap === 0) return 0;
  if (monthsLeft <= 0) return gap;
  return Math.ceil(gap / monthsLeft);
}

export function goalOnTrack(plannedMonthlyCents: Cents, paceCents: Cents): boolean {
  return plannedMonthlyCents >= paceCents;
}

/** Share of the goal reached, from 0 to 1. */
export function goalProgress(targetCents: Cents, savedCents: Cents): number {
  if (targetCents <= 0) return 1;
  return Math.min(1, Math.max(0, savedCents / targetCents));
}
