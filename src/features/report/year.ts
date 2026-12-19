import { planForMonth } from '@/features/activity/logic';
import type { Win } from '@/features/wins/logic';
import { categoryStatus, moneyLeft, spending } from '@/lib/money';
import type { Budget, Category, Cents, DateKey, MonthKey, MonthSummary } from '@/types';

/**
 * MonthFin Pro: the year in review. The Home card shows from December 15 to the end of January
 * (for the year just ending), and the page adds up that year's month summaries.
 */

/** The first day of December the Home card shows. */
export const YEAR_REVIEW_FROM_DAY = 15;

/** The year to offer a review of on this day, or null outside Dec 15 – Jan 31. */
export function reviewYearFor(today: DateKey): number | null {
  const year = Number(today.slice(0, 4));
  const month = today.slice(5, 7);
  const day = Number(today.slice(8, 10));
  if (month === '12' && day >= YEAR_REVIEW_FROM_DAY) return year;
  if (month === '01') return year - 1;
  return null;
}

export interface YearReview {
  year: number;
  /** Months of the year with at least one entry. */
  monthsLogged: number;
  incomeCents: Cents;
  /** Expenses plus debt payments, like Home's "spent". */
  spentCents: Cents;
  savedCents: Cents;
  debtPaidCents: Cents;
  leftCents: Cents;
  /** The month with the most money left (needs two logged months to compare). */
  bestMonth: { month: MonthKey; leftCents: Cents } | null;
  /** The three biggest spending categories, with their share of all expenses. */
  topCategories: { name: string; amountCents: Cents; share: number }[];
  /** Logged months where every planned category stayed within plan. */
  monthsWithinPlan: number;
  /** Of the logged months that had a plan. */
  monthsPlanned: number;
  checkins: number;
  /** Badges first earned this year. */
  wins: Win[];
}

export interface YearReviewInput {
  year: number;
  months: Record<MonthKey, MonthSummary>;
  categories: Pick<Category, 'id' | 'name' | 'kind'>[];
  budgets: Budget[];
  checkins: MonthKey[];
  earned: Win[];
  /** When each badge was first seen (from users/{uid}/private/wins). */
  record: Record<string, string> | null;
}

export function yearReview(input: YearReviewInput): YearReview {
  const prefix = `${input.year}-`;
  const keys = Object.keys(input.months)
    .filter((m) => m.startsWith(prefix) && input.months[m].entryCount > 0)
    .sort();
  const summaries = keys.map((m) => input.months[m]);
  const sum = (pick: (s: MonthSummary) => Cents) => summaries.reduce((t, s) => t + pick(s), 0);

  const byCategory: Record<string, Cents> = {};
  for (const s of summaries) {
    for (const [id, cents] of Object.entries(s.byCategory)) {
      byCategory[id] = (byCategory[id] ?? 0) + cents;
    }
  }
  const expenses = input.categories.filter((c) => c.kind === 'expense');
  const expenseTotal = expenses.reduce((t, c) => t + Math.max(0, byCategory[c.id] ?? 0), 0);
  const topCategories = expenses
    .map((c) => ({ name: c.name, amountCents: byCategory[c.id] ?? 0 }))
    .filter((c) => c.amountCents > 0)
    .sort((a, b) => b.amountCents - a.amountCents)
    .slice(0, 3)
    .map((c) => ({ ...c, share: c.amountCents / expenseTotal }));

  let bestMonth: YearReview['bestMonth'] = null;
  if (keys.length >= 2) {
    for (const m of keys) {
      const left = moneyLeft(input.months[m]);
      if (!bestMonth || left > bestMonth.leftCents) bestMonth = { month: m, leftCents: left };
    }
  }

  let monthsPlanned = 0;
  let monthsWithinPlan = 0;
  for (const m of keys) {
    const planned = Object.entries(planForMonth(input.budgets, m)).filter(([, c]) => c > 0);
    if (planned.length === 0) continue;
    monthsPlanned += 1;
    const within = planned.every(
      ([id, cents]) => categoryStatus(cents, input.months[m].byCategory[id] ?? 0).state !== 'over',
    );
    if (within) monthsWithinPlan += 1;
  }

  return {
    year: input.year,
    monthsLogged: keys.length,
    incomeCents: sum((s) => s.incomeCents),
    spentCents: sum(spending),
    savedCents: sum((s) => s.savedCents),
    debtPaidCents: sum((s) => s.debtPaidCents),
    leftCents: sum(moneyLeft),
    bestMonth,
    topCategories,
    monthsWithinPlan,
    monthsPlanned,
    checkins: input.checkins.filter((m) => m.startsWith(prefix)).length,
    wins: input.earned.filter((w) => input.record?.[w.id]?.startsWith(prefix)),
  };
}
