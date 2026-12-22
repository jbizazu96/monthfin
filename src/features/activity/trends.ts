import { dueDatesInMonth } from '@/features/bills/logic';
import { addMonthsToKey, moneyLeft } from '@/lib/money';
import type { Budget, Category, Cents, MonthKey, MonthSummary, RecurringItem } from '@/types';

import { planForMonth } from './logic';

/** A category whose spending moved: last finished month against the usual (up to 3 months before). */
export interface CategoryChange {
  categoryId: string;
  name: string;
  /** The last finished month. */
  month: MonthKey;
  lastCents: Cents;
  usualCents: Cents;
  /** last - usual: negative is less spent. */
  changeCents: Cents;
  /** changeCents / usualCents, e.g. -0.22. */
  share: number;
}

/** Changes smaller than this aren't worth a line: $10 and 10%. */
export const CHANGE_MIN_CENTS = 1000;
export const CHANGE_MIN_SHARE = 0.1;
/** The usual must be at least $20 a month, so a $3 category doesn't "double". */
export const CHANGE_MIN_USUAL_CENTS = 2000;
export const MAX_CHANGES = 3;

/**
 * Trends' "Biggest changes": the spending categories that moved the most in the last finished
 * month against their usual (the average of up to 3 finished months before it). Good news first
 * (less spent), then the biggest moves; at most 3.
 */
export function biggestChanges(
  categories: Pick<Category, 'id' | 'name' | 'kind'>[],
  finished: MonthKey[],
  summaries: Record<MonthKey, MonthSummary>,
): CategoryChange[] {
  const sorted = [...finished].sort();
  const month = sorted[sorted.length - 1];
  const before = sorted.slice(-4, -1);
  if (!month || before.length === 0) return [];
  const changes: CategoryChange[] = [];
  for (const category of categories) {
    if (category.kind !== 'expense') continue;
    const spentIn = (m: MonthKey) => summaries[m]?.byCategory[category.id] ?? 0;
    const usualCents = Math.round(before.reduce((sum, m) => sum + spentIn(m), 0) / before.length);
    if (usualCents < CHANGE_MIN_USUAL_CENTS) continue;
    const lastCents = spentIn(month);
    const changeCents = lastCents - usualCents;
    const share = changeCents / usualCents;
    if (Math.abs(changeCents) < CHANGE_MIN_CENTS || Math.abs(share) < CHANGE_MIN_SHARE) continue;
    changes.push({
      categoryId: category.id,
      name: category.name,
      month,
      lastCents,
      usualCents,
      changeCents,
      share,
    });
  }
  return changes
    .sort(
      (a, b) =>
        Number(a.changeCents > 0) - Number(b.changeCents > 0) ||
        Math.abs(b.changeCents) - Math.abs(a.changeCents),
    )
    .slice(0, MAX_CHANGES);
}

/** Savings minus debt at each month end (both lists are month by month, the same length). */
export function netWorthHistory(savings: Cents[], debts: Cents[]): Cents[] {
  return savings.map((saved, i) => saved - (debts[i] ?? 0));
}

/** A repeating paycheck and the months ahead with an extra payday in them. */
export interface ExtraPaydays {
  item: RecurringItem;
  /** 3 paydays (every 2 weeks) or 5 (weekly). */
  count: number;
  months: MonthKey[];
}

export const EXTRA_PAYDAY_MONTHS = 12;

/**
 * "Your 3-paycheck months": for each paycheck paid every 2 weeks (or every week), the months
 * from this one through the next 11 with one more payday than usual (3, or 5 for weekly pay).
 * Real dates from the paycheck's schedule; no amount is guessed.
 */
export function extraPaydayMonths(
  recurring: RecurringItem[],
  current: MonthKey,
  count = EXTRA_PAYDAY_MONTHS,
): ExtraPaydays[] {
  const result: ExtraPaydays[] = [];
  for (const item of recurring) {
    if (item.template?.type !== 'income') continue;
    const extra = item.frequency === 'biweekly' ? 3 : item.frequency === 'weekly' ? 5 : null;
    if (!extra) continue;
    const months: MonthKey[] = [];
    for (let i = 0; i < count; i++) {
      const month = addMonthsToKey(current, i);
      if (dueDatesInMonth(item, month).length >= extra) months.push(month);
    }
    if (months.length > 0) result.push({ item, count: extra, months });
  }
  return result.sort((a, b) => a.item.name.localeCompare(b.item.name));
}

/** Money left for each month, as on Home (0 for a month with nothing logged). */
export function moneyLeftByMonth(
  months: MonthKey[],
  summaries: Record<MonthKey, MonthSummary>,
): { month: MonthKey; cents: Cents }[] {
  return months.map((month) => ({
    month,
    cents: summaries[month] ? moneyLeft(summaries[month]) : 0,
  }));
}

/**
 * Whether a finished month kept to its plan: every category with a planned amount stayed within
 * it (the same rule as the "Under plan" win). null when that month had no plan.
 */
export function keptToPlan(
  month: MonthKey,
  budgets: Budget[],
  summaries: Record<MonthKey, MonthSummary>,
): boolean | null {
  const plan = Object.entries(planForMonth(budgets, month)).filter(([, cents]) => cents > 0);
  if (plan.length === 0) return null;
  const spent = summaries[month]?.byCategory ?? {};
  return plan.every(([id, planned]) => (spent[id] ?? 0) <= planned);
}
