import { planForMonth } from '@/features/activity/logic';
import type { Win } from '@/features/wins/logic';
import { categoryStatus, moneyLeft, spending } from '@/lib/money';
import { t } from '@/lib/i18n';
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

export interface ReviewYear {
  year: number;
  /** Months of that year with at least one entry. */
  monthsLogged: number;
  /** This year: its review covers the months so far. */
  current: boolean;
}

/**
 * Every year with entries, newest first, for "Year in review" in Profile and Trends (Josue's
 * request: past years stay open after the Home card is gone). Years after today's are left out.
 */
export function reviewYears(months: Record<MonthKey, MonthSummary>, today: DateKey): ReviewYear[] {
  const thisYear = Number(today.slice(0, 4));
  const counts = new Map<number, number>();
  for (const [month, summary] of Object.entries(months)) {
    const year = Number(month.slice(0, 4));
    if (summary.entryCount > 0 && year <= thisYear) counts.set(year, (counts.get(year) ?? 0) + 1);
  }
  return [...counts]
    .sort((a, b) => b[0] - a[0])
    .map(([year, monthsLogged]) => ({ year, monthsLogged, current: year === thisYear }));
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
  /** The whole year's spending per category (expense and income categories, as in byCategory). */
  byCategory: Record<string, Cents>;
  /** Expenses only (spentCents without debt payments), for "How your income was used". */
  expensesCents: Cents;
  /** Share of the income not spent ((income - spending) / income), or null with no income. */
  keptShare: number | null;
  /** The month with the least spending (needs two logged months to compare). */
  lightestMonth: { month: MonthKey; spentCents: Cents } | null;
  /** All twelve months, January first: money left, and whether it stayed within plan. */
  months: YearMonth[];
}

export interface YearMonth {
  month: MonthKey;
  logged: boolean;
  /** Money left that month (0 when nothing was logged). */
  leftCents: Cents;
  /** Every planned category stayed within plan; null without a plan or entries. */
  withinPlan: boolean | null;
}

/** One slice of "How your income was used". */
export interface IncomeUsePart {
  id: 'expenses' | 'debt' | 'saved' | 'left';
  cents: Cents;
}

/**
 * The income's parts for the second donut: everyday spending, debt payments, savings, and what
 * was left over (only when something was). Parts with nothing are left out.
 */
export function incomeUse(
  review: Pick<YearReview, 'expensesCents' | 'debtPaidCents' | 'savedCents' | 'leftCents'>,
): IncomeUsePart[] {
  const parts: IncomeUsePart[] = [
    { id: 'expenses', cents: review.expensesCents },
    { id: 'debt', cents: review.debtPaidCents },
    { id: 'saved', cents: review.savedCents },
    { id: 'left', cents: review.leftCents },
  ];
  return parts.filter((part) => part.cents > 0);
}

/** Questions for "Ask Coach about your year" (Coach looks back 12 months with MonthFin Pro). */
export function yearQuestions(year: number, topCategory: string | null): string[] {
  return [
    t('year.qHowWent', { year }),
    topCategory ? t('year.qTop', { category: topCategory }) : t('year.qWhere'),
    t('year.qNext', { next: year + 1 }),
    t('year.qBest', { year }),
    t('year.qSaved', { year }),
    t('year.qCompare', { year, previous: year - 1 }),
    t('year.qGoalNext', { next: year + 1 }),
  ];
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

  let lightestMonth: YearReview['lightestMonth'] = null;
  if (keys.length >= 2) {
    for (const m of keys) {
      const spent = spending(input.months[m]);
      if (!lightestMonth || spent < lightestMonth.spentCents) {
        lightestMonth = { month: m, spentCents: spent };
      }
    }
  }

  const within: Record<MonthKey, boolean | null> = {};
  for (const m of keys) {
    const planned = Object.entries(planForMonth(input.budgets, m)).filter(([, c]) => c > 0);
    within[m] =
      planned.length === 0
        ? null
        : planned.every(
            ([id, cents]) =>
              categoryStatus(cents, input.months[m].byCategory[id] ?? 0).state !== 'over',
          );
  }
  const planResults = Object.values(within).filter((w): w is boolean => w !== null);
  const monthsPlanned = planResults.length;
  const monthsWithinPlan = planResults.filter(Boolean).length;

  const months: YearMonth[] = Array.from({ length: 12 }, (_, i) => {
    const month = `${input.year}-${String(i + 1).padStart(2, '0')}`;
    const logged = keys.includes(month);
    return {
      month,
      logged,
      leftCents: logged ? moneyLeft(input.months[month]) : 0,
      withinPlan: logged ? within[month] : null,
    };
  });

  const incomeCents = sum((s) => s.incomeCents);
  const spentCents = sum(spending);

  return {
    year: input.year,
    monthsLogged: keys.length,
    incomeCents,
    spentCents,
    savedCents: sum((s) => s.savedCents),
    debtPaidCents: sum((s) => s.debtPaidCents),
    leftCents: sum(moneyLeft),
    bestMonth,
    topCategories,
    monthsWithinPlan,
    monthsPlanned,
    checkins: input.checkins.filter((m) => m.startsWith(prefix)).length,
    wins: input.earned.filter((w) => input.record?.[w.id]?.startsWith(prefix)),
    byCategory,
    expensesCents: sum((s) => s.spentCents),
    keptShare: incomeCents > 0 ? (incomeCents - spentCents) / incomeCents : null,
    lightestMonth,
    months,
  };
}
