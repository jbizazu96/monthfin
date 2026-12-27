import { differenceInCalendarDays, endOfMonth } from 'date-fns';

import type { TextColor } from '@/components/AppText';
import type { ProgressTone } from '@/components/ProgressBar';
import { COLOR_KEYS, type ColorKey } from '@/components/iconKeys';
import type { DebtRow } from '@/features/debts/logic';

import {
  addMonthsToKey,
  categoryStatus,
  type CategoryStatus,
  formatDate,
  moneyLeft,
  parseDateKey,
  parseMonthKey,
  simulatePayoff,
  spending,
} from '@/lib/money';
import type { Budget, Category, Cents, DateKey, MonthKey, MonthSummary } from '@/types';

/** How many months the income vs spending chart shows. */
export const CHART_MONTHS = 6;

/** The `count` months ending with `last`, oldest first. */
export function monthsEndingAt(last: MonthKey, count = CHART_MONTHS): MonthKey[] {
  return Array.from({ length: count }, (_, i) => addMonthsToKey(last, i - count + 1));
}

// A type (not an interface) so the chart library can treat it as a plain record.
export type ChartBar = {
  month: MonthKey;
  /** Short label under the bars: "Jul". */
  label: string;
  /** In dollars (the chart's scale), not cents. */
  income: number;
  spent: number;
};

/** One pair of bars per month. Months without a summary are zero. */
export function chartBars(
  months: MonthKey[],
  summaries: Record<MonthKey, MonthSummary>,
): ChartBar[] {
  return months.map((month) => {
    const summary = summaries[month];
    return {
      month,
      label: formatDate(parseMonthKey(month), 'MMM'),
      income: summary ? summary.incomeCents / 100 : 0,
      spent: summary ? spending(summary) / 100 : 0,
    };
  });
}

/** Average money left over the given months that have entries; null when none have any. */
export function averageLeftOver(
  months: MonthKey[],
  summaries: Record<MonthKey, MonthSummary>,
): Cents | null {
  const used = months.map((m) => summaries[m]).filter((s) => s && s.entryCount > 0);
  if (used.length === 0) return null;
  return Math.round(used.reduce((sum, s) => sum + moneyLeft(s), 0) / used.length);
}

/**
 * The plan for a month: its own, or else the latest earlier month's (plans carry forward until
 * someone changes them). Empty when there is no plan at all yet.
 */
export function planForMonth(budgets: Budget[], month: MonthKey): Record<string, Cents> {
  const earlier = budgets.filter((b) => b.id <= month).sort((a, b) => b.id.localeCompare(a.id));
  return earlier[0]?.plannedCents ?? {};
}

export interface CategoryRow {
  category: Pick<Category, 'id' | 'name' | 'icon'>;
  status: CategoryStatus;
}

/**
 * Budget by category: every expense category with a plan or with spending this month, in the
 * household's order.
 */
export function categoryRows(
  categories: Pick<Category, 'id' | 'name' | 'icon' | 'kind'>[],
  planned: Record<string, Cents>,
  byCategory: Record<string, Cents>,
): CategoryRow[] {
  return categories
    .filter((c) => c.kind === 'expense')
    .map((category) => ({
      category,
      status: categoryStatus(planned[category.id] ?? 0, byCategory[category.id] ?? 0),
    }))
    .filter((row) => row.status.plannedCents > 0 || row.status.actualCents > 0);
}

/** Days left in the month after today (0 on the last day); null for other months. */
export function daysLeftInMonth(month: MonthKey, today: DateKey): number | null {
  if (today.slice(0, 7) !== month) return null;
  return differenceInCalendarDays(endOfMonth(parseDateKey(today)), parseDateKey(today));
}

/**
 * A category's average spending over the months before `month` that have entries
 * (up to `count` of them); null when there is no history yet.
 */
export function categoryAverage(
  categoryId: string,
  month: MonthKey,
  summaries: Record<MonthKey, MonthSummary>,
  count = 3,
): Cents | null {
  const past = Object.keys(summaries)
    .filter((m) => m < month && summaries[m].entryCount > 0)
    .sort()
    .slice(-count);
  if (past.length === 0) return null;
  const total = past.reduce((sum, m) => sum + (summaries[m].byCategory[categoryId] ?? 0), 0);
  return Math.round(total / past.length);
}

/** A friendlier plan amount: rounded up to the next $25. */
export function suggestedPlan(cents: Cents): Cents {
  const step = 2500;
  return Math.ceil(cents / step) * step;
}

export interface DebtSummary {
  leftCents: Cents;
  /** Month every debt is paid off at today's payments, or null if they don't cover interest. */
  debtFreeMonth: MonthKey | null;
}

/**
 * Debt left across loans and cards, and when it is all paid at what's really paid on each
 * (`DebtRow.paceCents`); a debt paid off frees its money for the others.
 */
export function debtSummary(
  rows: Pick<DebtRow, 'account' | 'leftCents' | 'paceCents'>[],
  currentMonth: MonthKey,
): DebtSummary | null {
  const debts = rows.map((row) => ({
    id: row.account.id,
    balanceCents: row.leftCents,
    apr: row.account.interestRate,
    minPaymentCents: row.paceCents,
  }));
  if (debts.length === 0) return null;
  const leftCents = debts.reduce((sum, d) => sum + d.balanceCents, 0);
  const plan = simulatePayoff(debts);
  return {
    leftCents,
    debtFreeMonth: plan ? addMonthsToKey(currentMonth, plan.months) : null,
  };
}

/**
 * Colors for a category's spending against its plan (Josue's choice):
 * over the plan is red, exactly at the plan is green, below it is harvest (yellow).
 * Without a plan there is no bar and the amount stays plain.
 */
export function budgetColors(status: Pick<CategoryStatus, 'plannedCents' | 'actualCents'>): {
  bar: ProgressTone;
  text: TextColor;
} {
  const { plannedCents, actualCents } = status;
  if (plannedCents <= 0) return { bar: 'harvest', text: 'ink' };
  if (actualCents > plannedCents) return { bar: 'over', text: 'overInk' };
  if (actualCents === plannedCents) return { bar: 'evergreen', text: 'evergreen' };
  return { bar: 'harvest', text: 'ink' };
}

/** The spending donut shows this many slices at most; the smallest categories share "Other". */
export const PIE_MAX_SLICES = 7;

export interface SpendingSlice {
  id: string;
  name: string;
  cents: Cents;
  /** Share of the month's spending, 0-1. */
  share: number;
  /** Where the slice starts and ends on the circle, 0-1 from 12 o'clock. */
  start: number;
  end: number;
  /** The category's color, or 'other' (grey) for the smallest categories grouped together. */
  color: ColorKey | 'other';
}

/**
 * Activity's "Where the money went" donut: each category's spending this month, biggest first,
 * in the category's own color (the next free one when two share a color). Past 7 categories,
 * the smallest are grouped under `otherName`. Empty when nothing was spent.
 */
export function spendingSlices(
  items: { id: string; name: string; cents: Cents; color: ColorKey | 'other' }[],
  otherName: string,
  max = PIE_MAX_SLICES,
): SpendingSlice[] {
  const spent = items.filter((item) => item.cents > 0).sort((a, b) => b.cents - a.cents);
  const total = spent.reduce((sum, item) => sum + item.cents, 0);
  if (total === 0) return [];
  const kept =
    spent.length > max
      ? [
          ...spent.slice(0, max - 1),
          {
            id: 'other',
            name: otherName,
            cents: spent.slice(max - 1).reduce((sum, item) => sum + item.cents, 0),
            color: 'other' as const,
          },
        ]
      : spent;
  const used = new Set<ColorKey | 'other'>();
  let at = 0;
  return kept.map((item) => {
    const color: ColorKey | 'other' = used.has(item.color)
      ? (COLOR_KEYS.find((key) => !used.has(key)) ?? item.color)
      : item.color;
    used.add(color);
    const share = item.cents / total;
    const slice = { ...item, color, share, start: at, end: at + share };
    at += share;
    return slice;
  });
}

/** Trends look back this many months, this one included (fewer when the person started later). */
export const TREND_MONTHS = 12;

/** The months Trends shows, oldest first: the last 12, never before the first month that opens. */
export function trendMonths(
  current: MonthKey,
  firstOpen: MonthKey,
  count = TREND_MONTHS,
): MonthKey[] {
  return monthsEndingAt(current, count).filter((month) => month >= firstOpen);
}

// A type (not an interface) so the chart library can treat it as a plain record.
export type TrendBar = {
  month: MonthKey;
  /** Short label under the bars: "Jul". */
  label: string;
  /** In dollars (the chart's scale), not cents. */
  spent: number;
  plan: number;
};

/** One category's spending and plan, month by month (in dollars, for the chart). */
export function categoryTrend(
  categoryId: string,
  months: MonthKey[],
  summaries: Record<MonthKey, MonthSummary>,
  budgets: Budget[],
): TrendBar[] {
  // Months logged before the first plan was saved (Trends can start earlier, with entries
  // added for past months) show that first plan, so every month has its plan bar.
  const first = [...budgets].sort((a, b) => a.id.localeCompare(b.id))[0];
  return months.map((month) => {
    const plan = first && month < first.id ? first.plannedCents : planForMonth(budgets, month);
    return {
      month,
      label: formatDate(parseMonthKey(month), 'MMM'),
      spent: (summaries[month]?.byCategory[categoryId] ?? 0) / 100,
      plan: (plan[categoryId] ?? 0) / 100,
    };
  });
}

/** The spending category with the most spent over these months, to show first; null if none. */
export function busiestCategory(
  categories: Pick<Category, 'id' | 'kind'>[],
  months: MonthKey[],
  summaries: Record<MonthKey, MonthSummary>,
): string | null {
  let best: { id: string; cents: Cents } | null = null;
  for (const category of categories.filter((c) => c.kind === 'expense')) {
    const cents = months.reduce(
      (sum, month) => sum + (summaries[month]?.byCategory[category.id] ?? 0),
      0,
    );
    if (cents > 0 && (!best || cents > best.cents)) best = { id: category.id, cents };
  }
  return best?.id ?? null;
}

/**
 * The month's green card on Activity: how this month's spending compares with the month before
 * ("$120 less spent than November"). null when either month has nothing logged. Within 1% (or
 * $5) counts as about the same. Spending is expenses and debt payments, as everywhere.
 */
export function spendingCompare(
  current: MonthSummary | undefined,
  previous: MonthSummary | undefined,
): { kind: 'less' | 'more' | 'same'; cents: Cents } | null {
  if (!current || !previous || current.entryCount === 0 || previous.entryCount === 0) return null;
  const now = spending(current);
  const before = spending(previous);
  const diff = now - before;
  if (Math.abs(diff) <= Math.max(500, before * 0.01)) return { kind: 'same', cents: 0 };
  return { kind: diff < 0 ? 'less' : 'more', cents: Math.abs(diff) };
}

/** "3 of 5 within plan": categories with a plan, and how many of them are at or under it. */
export function withinPlan(rows: CategoryRow[]): { within: number; planned: number } {
  const planned = rows.filter((row) => row.status.plannedCents > 0);
  return {
    within: planned.filter((row) => row.status.actualCents <= row.status.plannedCents).length,
    planned: planned.length,
  };
}
