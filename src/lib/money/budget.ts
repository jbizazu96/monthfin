import type { Cents } from '@/types';

/** A category gets a heads-up when it reaches this share of its plan. */
export const HEADS_UP_RATIO = 0.8;

export type CategoryState = 'unplanned' | 'on_track' | 'heads_up' | 'over';

export interface CategoryStatus {
  plannedCents: Cents;
  actualCents: Cents;
  /** actual - planned. Over budget when > 0. */
  diffCents: Cents;
  /** planned - actual, never below 0. */
  remainingCents: Cents;
  /** actual / planned, or null when nothing is planned. */
  ratio: number | null;
  state: CategoryState;
}

export function categoryStatus(plannedCents: Cents, actualCents: Cents): CategoryStatus {
  const diffCents = actualCents - plannedCents;
  const remainingCents = Math.max(0, plannedCents - actualCents);
  if (plannedCents <= 0) {
    return {
      plannedCents,
      actualCents,
      diffCents,
      remainingCents,
      ratio: null,
      state: actualCents > 0 ? 'over' : 'unplanned',
    };
  }
  const ratio = actualCents / plannedCents;
  const state: CategoryState =
    diffCents > 0 ? 'over' : ratio >= HEADS_UP_RATIO ? 'heads_up' : 'on_track';
  return { plannedCents, actualCents, diffCents, remainingCents, ratio, state };
}

export function totalPlanned(plannedCents: Record<string, Cents>): Cents {
  return Object.values(plannedCents).reduce((sum, cents) => sum + cents, 0);
}
