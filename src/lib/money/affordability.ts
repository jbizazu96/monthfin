import type { Cents, MonthKey, MonthSummary } from '@/types';

import { addMonthsToKey, monthsBetween } from './dates';
import { income, spending } from './summary';

// "Can we afford it?" for a big purchase, from the household's own finished months.

/** How many finished months the usual money left is averaged over. */
export const USUAL_MONTHS = 6;

export interface UsualLeft {
  /** Average money left in a finished month (can be negative). */
  averageCents: Cents;
  /** How many months it is based on (0 when there is no finished month yet). */
  months: number;
}

/**
 * The money usually left at the end of a month, before anything is put into savings (income
 * minus spending): the average of the last 6 finished months (before `currentMonth`) that have
 * anything logged. Savings goals are counted separately (`committedCents`), never twice.
 */
export function usualMoneyLeft(
  summaries: Record<MonthKey, MonthSummary>,
  currentMonth: MonthKey,
): UsualLeft {
  const finished = Object.keys(summaries)
    .filter((month) => month < currentMonth && summaries[month].entryCount > 0)
    .sort()
    .slice(-USUAL_MONTHS);
  if (finished.length === 0) return { averageCents: 0, months: 0 };
  const total = finished.reduce(
    (sum, month) => sum + income(summaries[month]) - spending(summaries[month]),
    0,
  );
  return { averageCents: Math.round(total / finished.length), months: finished.length };
}

/** Months to save from next month through the target month: Dec 2026 -> June 2027 is 6. */
export function monthsToSave(currentMonth: MonthKey, targetMonth: MonthKey): number {
  return Math.max(1, monthsBetween(currentMonth, targetMonth));
}

/** The monthly amount that saves `amount` in `months`, rounded up to a whole dollar. */
export function monthlyToSave(amountCents: Cents, months: number): Cents {
  if (amountCents <= 0) return 0;
  return Math.ceil(amountCents / Math.max(1, months) / 100) * 100;
}

/** The month the savings are complete at `monthlyCents`, starting next month. */
export function readyMonth(
  amountCents: Cents,
  monthlyCents: Cents,
  currentMonth: MonthKey,
): MonthKey | null {
  if (amountCents <= 0) return currentMonth;
  if (monthlyCents <= 0) return null;
  return addMonthsToKey(currentMonth, Math.ceil(amountCents / monthlyCents));
}

/** The month each share of the savings is reached (25%, 50%, 75%, 100%). */
export function savingMilestones(
  amountCents: Cents,
  monthlyCents: Cents,
  currentMonth: MonthKey,
): { share: number; month: MonthKey }[] {
  if (amountCents <= 0 || monthlyCents <= 0) return [];
  return [0.25, 0.5, 0.75, 1].map((share) => ({
    share,
    month: addMonthsToKey(
      currentMonth,
      Math.max(1, Math.ceil((amountCents * share) / monthlyCents)),
    ),
  }));
}

export type AffordLevel = 'comfortable' | 'doable' | 'tight';

/** Comfortable under 40% of the usual money left, doable under 75%, otherwise tight. */
export function affordLevel(share: number): AffordLevel {
  if (share < 0.4) return 'comfortable';
  if (share < 0.75) return 'doable';
  return 'tight';
}

export interface AffordInput {
  /** What has to be saved before buying (price, down payment, or 0 for a full loan). */
  saveCents: Cents;
  /** Months to save it in. */
  months: number;
  /** Money usually left in a month. */
  usualLeftCents: Cents;
  /** Already promised each month (other goals' monthly amounts), counted first. */
  committedCents: Cents;
  /** The loan payment after buying (0 when paying cash). */
  paymentCents: Cents;
  /** New monthly costs after buying (insurance, gas...). */
  runningCents: Cents;
  /**
   * What stops being paid once it's bought (a home: the rent or mortgage paid now). It is free
   * for the new costs after buying, never while saving for it (the rent is still paid then).
   */
  freedCents?: Cents;
}

export interface Affordability {
  /** To set aside each month until the target month. */
  monthlyCents: Cents;
  /** Usual money left minus what other goals already take. */
  availableCents: Cents;
  /** The bigger of saving now and paying after, as a share of what's available. */
  share: number;
  level: AffordLevel;
  /** Usual money left once it's bought: available plus what stops, minus the new costs. */
  leftAfterCents: Cents;
  /** Free each month once it's bought (available plus what stops being paid). */
  availableAfterCents: Cents;
}

/** `part` as a share of `whole`; nothing to pay is 0, something with nothing free is Infinity. */
function shareOf(part: Cents, whole: Cents): number {
  if (part <= 0) return 0;
  return whole > 0 ? part / whole : Infinity;
}

/**
 * The verdict: how much of the usual money left the purchase takes, while saving for it and
 * after buying it (loan payment plus new costs, against the money left plus what stops being
 * paid, like a rent), with other goals counted first. The harder of the two decides.
 */
export function checkAffordability(input: AffordInput): Affordability {
  const monthlyCents = monthlyToSave(input.saveCents, input.months);
  const availableCents = input.usualLeftCents - input.committedCents;
  const availableAfterCents = availableCents + Math.max(0, input.freedCents ?? 0);
  const after = input.paymentCents + input.runningCents;
  const share = Math.max(
    shareOf(monthlyCents, availableCents),
    shareOf(after, availableAfterCents),
  );
  return {
    monthlyCents,
    availableCents,
    share,
    level: affordLevel(share),
    leftAfterCents: availableAfterCents - after,
    availableAfterCents,
  };
}

/**
 * The nearest month from `from` (at most `maxMonths` later) where saving `saveCents` is no
 * longer tight, or null if none is.
 */
export function firstDoableMonth(
  input: Omit<AffordInput, 'months'>,
  currentMonth: MonthKey,
  from: MonthKey,
  maxMonths = 60,
): MonthKey | null {
  for (let i = 0; i <= maxMonths; i++) {
    const month = addMonthsToKey(from, i);
    const result = checkAffordability({ ...input, months: monthsToSave(currentMonth, month) });
    if (result.level !== 'tight') return month;
  }
  return null;
}
