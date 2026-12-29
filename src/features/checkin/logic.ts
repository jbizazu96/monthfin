import { addDays } from 'date-fns';

import {
  addMonthsToKey,
  type BalanceEntry,
  type DatedBalanceEntry,
  expectedIncomeInMonth,
  formatDate,
  parseDateKey,
  savingsBalance,
  spending,
  toDateKey,
  totalDebtHistory,
} from '@/lib/money';
import type {
  Account,
  Budget,
  Category,
  Cents,
  DateKey,
  Goal,
  MonthKey,
  MonthSummary,
  RecurringItem,
} from '@/types';

import { categoryRows, planForMonth, suggestedPlan } from '@/features/activity/logic';
import { dueDatesInMonth } from '@/features/bills/logic';
import {
  fallsShort,
  goalNeed,
  monthNet,
  monthProgress,
  replanChoices,
} from '@/features/goals/logic';
import { t } from '@/lib/i18n';
import { CHECKIN_LATE_DAYS, checkinReminderDay } from '@/lib/notifications/checkinDays';

// The monthly check-in (mockups 15-17): look back at a month, then plan the next one.

/** From this day on, the check-in looks back at the current month (the reminder comes on the 28th). */
export const CHECKIN_FROM_DAY = 25;
/** Until this day of the next month, Home still offers the check-in for the month before. */
export const CHECKIN_UNTIL_DAY = 10;

/** The month a check-in today looks back at: this month near its end, else the month before. */
export function checkinMonth(today: DateKey): MonthKey {
  const month = today.slice(0, 7);
  return Number(today.slice(8, 10)) >= CHECKIN_FROM_DAY ? month : addMonthsToKey(month, -1);
}

/** How long "Later" hides the check-in card on Home. */
export const SNOOZE_DAYS = 2;

/** The day the card comes back after "Later" today. */
export function snoozeUntil(today: DateKey): DateKey {
  return toDateKey(addDays(parseDateKey(today), SNOOZE_DAYS));
}

/**
 * Whether Home shows the check-in card: near the end of a month (or early in the next) when
 * that month has entries and nobody in the household has checked in for it yet. "Later" hides
 * it until `snoozedUntil`.
 */
export function shouldOfferCheckin(
  today: DateKey,
  checkedIn: MonthKey[],
  summaries: Record<MonthKey, MonthSummary>,
  snoozedUntil: DateKey | null = null,
): boolean {
  const day = Number(today.slice(8, 10));
  if (day < CHECKIN_FROM_DAY && day > CHECKIN_UNTIL_DAY) return false;
  if (snoozedUntil && today < snoozedUntil) return false;
  const month = checkinMonth(today);
  return !checkedIn.includes(month) && (summaries[month]?.entryCount ?? 0) > 0;
}

/**
 * The month the check-in opens by itself for, at the first open from the 1st to the 5th
 * (Josue's rule): last month, when it has entries, nobody in the household checked in for it or
 * kept its plan, and it hasn't opened by itself for this person yet. Otherwise null.
 */
export function autoOpenCheckinFor(
  today: DateKey,
  settled: MonthKey[],
  summaries: Record<MonthKey, MonthSummary>,
  openedFor: MonthKey | null,
): MonthKey | null {
  if (Number(today.slice(8, 10)) > CHECKIN_LATE_DAYS) return null;
  const month = addMonthsToKey(today.slice(0, 7), -1);
  if (settled.includes(month) || openedFor === month) return null;
  return (summaries[month]?.entryCount ?? 0) > 0 ? month : null;
}

/** How far back a late check-in can go. */
export const CHECKIN_MONTHS_BACK = 12;

/**
 * The months a check-in can look back at, newest first: the usual one and up to a year before
 * it, starting from the first month with entries. Missed months can be made up this way.
 */
export function checkinChoices(
  today: DateKey,
  summaries: Record<MonthKey, MonthSummary>,
): MonthKey[] {
  const latest = checkinMonth(today);
  const used = Object.keys(summaries).filter((m) => summaries[m].entryCount > 0);
  const first = used.sort()[0] ?? latest;
  const months: MonthKey[] = [];
  for (let back = 0; back <= CHECKIN_MONTHS_BACK; back++) {
    const month = addMonthsToKey(latest, -back);
    if (back > 0 && month < first) break;
    months.push(month);
  }
  return months;
}

/** What the household kept: income minus spending (money moved to savings counts as kept). */
export function keptCents(summary: MonthSummary): Cents {
  return summary.incomeCents - spending(summary);
}

export type HighlightKind = 'best' | 'over' | 'debt' | 'saved';

export interface Highlight {
  kind: HighlightKind;
  title: string;
  body: string;
}

type Money = (cents: Cents) => string;

/**
 * Up to three short lines about the month: the category furthest under plan, the one furthest
 * over plan, and how debt (or else savings) moved. Over plan is a nudge, never a scolding.
 */
export function recapHighlights(input: {
  categories: Pick<Category, 'id' | 'name' | 'icon' | 'kind'>[];
  planned: Record<string, Cents>;
  summary: MonthSummary;
  debt: DebtChange | null;
  money: Money;
}): Highlight[] {
  const { categories, planned, summary, debt, money } = input;
  const rows = categoryRows(categories, planned, summary.byCategory);
  const highlights: Highlight[] = [];

  const best = rows
    .filter(
      (row) =>
        row.status.plannedCents > 0 && row.status.actualCents > 0 && row.status.diffCents < 0,
    )
    .sort((a, b) => a.status.diffCents - b.status.diffCents)[0];
  if (best) {
    highlights.push({
      kind: 'best',
      title: t('checkin.underPlan', {
        name: best.category.name,
        amount: money(-best.status.diffCents),
      }),
      body: t('checkin.bestCategory'),
    });
  }

  const over = rows
    .filter((row) => row.status.diffCents > 0)
    .sort((a, b) => b.status.diffCents - a.status.diffCents)[0];
  if (over) {
    highlights.push({
      kind: 'over',
      title:
        over.status.plannedCents > 0
          ? t('checkin.overPlan', {
              name: over.category.name,
              amount: money(over.status.diffCents),
            })
          : t('checkin.noPlan', {
              name: over.category.name,
              amount: money(over.status.actualCents),
            }),
      body: t('checkin.planNext'),
    });
  }

  if (debt && debt.changeCents === null) {
    highlights.push({
      kind: 'debt',
      title: t('checkin.debtLeft', { amount: money(debt.nowCents) }),
      body: t('checkin.startingPoint'),
    });
  } else if (debt && debt.changeCents !== null) {
    highlights.push({
      kind: 'debt',
      title:
        debt.changeCents <= 0
          ? t('checkin.debtDown', { amount: money(debt.nowCents) })
          : t('checkin.debtIs', { amount: money(debt.nowCents) }),
      body:
        debt.changeCents < 0
          ? t('checkin.lessBefore', { amount: money(-debt.changeCents) })
          : debt.changeCents > 0
            ? t('checkin.moreBefore', { amount: money(debt.changeCents) })
            : t('checkin.sameBefore'),
    });
  } else if (summary.savedCents > 0) {
    highlights.push({
      kind: 'saved',
      title: t('checkin.putIntoSavings', { amount: money(summary.savedCents) }),
      body: t('checkin.setAside'),
    });
  }
  return highlights;
}

export interface DebtChange {
  nowCents: Cents;
  /**
   * Change since the end of the month before. Negative means debt went down. null when every
   * debt was added this month (nothing to compare with yet).
   */
  changeCents: Cents | null;
}

/**
 * Total debt at the end of `month` and how it changed during it; null without debts.
 * Debts first added during the month count in the total but not in the change, so adding an
 * old loan to the app doesn't read as "debt went up".
 */
export function debtChange(
  accounts: Pick<Account, 'id' | 'type' | 'openingBalanceCents' | 'openedOn'>[],
  entries: DatedBalanceEntry[],
  month: MonthKey,
): DebtChange | null {
  if (!accounts.some((a) => a.type === 'debt' || a.type === 'credit_card')) return null;
  const [nowCents] = totalDebtHistory(accounts, entries, [month]);
  const older = accounts.filter(
    (a) => (a.type === 'debt' || a.type === 'credit_card') && a.openedOn < `${month}-01`,
  );
  if (older.length === 0) return { nowCents, changeCents: null };
  const [before, after] = totalDebtHistory(older, entries, [addMonthsToKey(month, -1), month]);
  return { nowCents, changeCents: after - before };
}

export interface PlanSuggestion {
  categoryId: string;
  name: string;
  direction: 'raise' | 'lower';
  /** How many months in a row (up to 3) it went over (or stayed under) plan. */
  months: number;
  toCents: Cents;
}

/** Lowering a plan is only suggested when it frees up at least this much. */
const MIN_LOWER_CENTS = 2500;

/**
 * Tips for the new plan, from the months up to `month`:
 * - Raise: over plan in `month` (and in a row before it, up to 3 months). A friendly amount
 *   (rounded up to $25) that covers their average, when the new plan has less.
 * - Lower: under plan 3 months in a row. Enough for the highest of those months (rounded up to
 *   $25), when that frees up at least $25. Not for categories with nothing logged (maybe
 *   forgotten, not saved).
 */
export function planSuggestions(input: {
  categories: Pick<Category, 'id' | 'name' | 'kind'>[];
  budgets: Budget[];
  summaries: Record<MonthKey, MonthSummary>;
  month: MonthKey;
  nextPlan: Record<string, Cents | null>;
}): PlanSuggestion[] {
  const { categories, budgets, summaries, month, nextPlan } = input;
  const suggestions: PlanSuggestion[] = [];
  const recent = [0, 1, 2].map((back) => addMonthsToKey(month, -back));
  for (const category of categories) {
    if (category.kind !== 'expense') continue;
    const next = nextPlan[category.id] ?? 0;
    const history = recent.map((m) => ({
      planned: planForMonth(budgets, m)[category.id] ?? 0,
      actual: summaries[m]?.byCategory[category.id] ?? 0,
      logged: (summaries[m]?.entryCount ?? 0) > 0,
    }));

    const overRun: Cents[] = [];
    for (const h of history) {
      if (h.planned <= 0 || h.actual <= h.planned) break;
      overRun.push(h.actual);
    }
    if (overRun.length > 0) {
      const average = overRun.reduce((sum, c) => sum + c, 0) / overRun.length;
      const toCents = suggestedPlan(Math.round(average));
      if (toCents > next) {
        suggestions.push({
          categoryId: category.id,
          name: category.name,
          direction: 'raise',
          months: overRun.length,
          toCents,
        });
      }
      continue;
    }

    const under = history.every((h) => h.logged && h.planned > 0 && h.actual < h.planned);
    const highest = Math.max(...history.map((h) => h.actual));
    if (under && highest > 0) {
      const toCents = suggestedPlan(highest);
      if (toCents <= next - MIN_LOWER_CENTS) {
        suggestions.push({
          categoryId: category.id,
          name: category.name,
          direction: 'lower',
          months: history.length,
          toCents,
        });
      }
    }
  }
  return suggestions;
}

export function suggestionText(
  suggestion: PlanSuggestion,
  monthName: string,
  money: Money,
  currentCents: Cents,
): string {
  if (suggestion.direction === 'lower') {
    return t('checkin.lowerText', {
      name: suggestion.name,
      count: suggestion.months,
      to: money(suggestion.toCents),
      free: money(currentCents - suggestion.toCents),
    });
  }
  const to = money(suggestion.toCents);
  return suggestion.months > 1
    ? t('checkin.raiseRow', { name: suggestion.name, count: suggestion.months, to })
    : t('checkin.raiseIn', { name: suggestion.name, month: monthName, to });
}

/** "Raise to $900" or "Lower to $450". */
export function suggestionButton(suggestion: PlanSuggestion, money: Money): string {
  return t(suggestion.direction === 'raise' ? 'checkin.raiseTo' : 'checkin.lowerTo', {
    amount: money(suggestion.toCents),
  });
}

/** How many rows "Plan next month" shows before "Show all N categories". */
export const PLAN_ROWS_SHOWN = 5;

/**
 * Expense categories for the plan list: those with a plan or with spending in the month looked
 * at come first (in the household's order), then the rest.
 */
export function planCategories<C extends Pick<Category, 'id' | 'kind'>>(
  categories: C[],
  plan: Record<string, Cents | null>,
  byCategory: Record<string, Cents>,
): C[] {
  const expense = categories.filter((c) => c.kind === 'expense');
  const used = (c: C) => (plan[c.id] ?? 0) > 0 || (byCategory[c.id] ?? 0) > 0;
  return [...expense.filter(used), ...expense.filter((c) => !used(c))];
}

/** The plan to save: amounts left empty or at $0 are left out. */
export function cleanPlan(plan: Record<string, Cents | null>): Record<string, Cents> {
  const result: Record<string, Cents> = {};
  for (const [id, cents] of Object.entries(plan)) {
    if (cents !== null && cents > 0) result[id] = cents;
  }
  return result;
}

export interface PlanTotals {
  /** The spending categories' plans only (what "Planned spending" shows). */
  categoriesCents: Cents;
  /** All money going out: category plans, debt payments due in the month, and savings goals. */
  plannedCents: Cents;
  debtCents: Cents;
  goalCents: Cents;
  incomeCents: Cents;
  /** Income minus all money going out (plannedCents). Can be negative. */
  leftCents: Cents;
}

/**
 * Totals under the plan. Income is what the paychecks bring in that month (real paydays), or
 * the month looked at's income when there are no paychecks set up.
 */
export function planTotals(input: {
  plan: Record<string, Cents | null>;
  recurring: RecurringItem[];
  month: MonthKey;
  fallbackIncomeCents: Cents;
  /** What savings goals plan to put in that month (see goalsMonthlyIn). */
  goalCents?: Cents;
}): PlanTotals {
  const { plan, recurring, month, fallbackIncomeCents, goalCents = 0 } = input;
  const categoriesCents = Object.values(cleanPlan(plan)).reduce((sum, c) => sum + c, 0);
  const debtCents = recurring
    .filter((item) => item.template.type === 'debt_payment')
    .reduce(
      (sum, item) => sum + item.template.amountCents * dueDatesInMonth(item, month).length,
      0,
    );
  const paychecks = expectedIncomeInMonth(
    recurring
      .filter((item) => item.template.type === 'income')
      .map((item) => ({
        amountCents: item.template.amountCents,
        frequency: item.frequency,
        nextDate: item.nextDate,
      })),
    month,
  );
  const incomeCents = paychecks > 0 ? paychecks : fallbackIncomeCents;
  const plannedCents = categoriesCents + debtCents + goalCents;
  return {
    categoriesCents,
    plannedCents,
    debtCents,
    goalCents,
    incomeCents,
    leftCents: incomeCents - plannedCents,
  };
}

/** A savings goal whose plan no longer reaches it by its month, offered on the plan step. */
export interface BehindGoal {
  goal: Pick<Goal, 'id' | 'name' | 'targetCents' | 'targetDate' | 'monthlyCents'>;
  /** The month checked in: its amount and what went in. */
  dueCents: Cents;
  addedCents: Cents;
  /** Keep the month: what the planned month and after need. */
  keepDateCents: Cents;
  /** Keep the monthly amount: when it gets there. */
  keepMonthlyMonth: MonthKey;
}

/**
 * Savings goals behind their plan going into `plannedMonth` (Josue's rule: a short month is
 * caught at the next month's planning): from what was saved by the end of `month`, the planned
 * month needs more than the goal's monthly amount. Reached goals, goals ending before the
 * planned month and goals without a monthly amount are left out.
 */
export function behindGoals(
  goals: Pick<
    Goal,
    | 'id'
    | 'name'
    | 'type'
    | 'targetCents'
    | 'targetDate'
    | 'startMonth'
    | 'accountId'
    | 'monthlyCents'
  >[],
  accounts: (Pick<Account, 'id' | 'openingBalanceCents'> & Partial<Pick<Account, 'openedOn'>>)[],
  entries: (BalanceEntry & { date: DateKey })[],
  month: MonthKey,
): BehindGoal[] {
  const plannedMonth = addMonthsToKey(month, 1);
  const byMonthEnd = entries.filter((e) => e.date < `${plannedMonth}-01`);
  return goals.flatMap((goal) => {
    const planned = goal.monthlyCents;
    if (goal.type !== 'save' || !planned || goal.targetDate < plannedMonth) return [];
    const account = accounts.find((a) => a.id === goal.accountId);
    if (!account) return [];
    const saved = savingsBalance(account, byMonthEnd);
    if (saved >= goal.targetCents) return [];
    if (!fallsShort(goalNeed(goal, saved, plannedMonth).monthlyCents, planned)) return [];
    const ways = replanChoices(goal, saved, planned, plannedMonth);
    if (!ways) return [];
    const progress = monthProgress(
      goal,
      saved,
      monthNet(account.id, byMonthEnd, month, account.openedOn),
      month,
    );
    return [
      {
        goal,
        dueCents: progress.dueCents,
        addedCents: progress.addedCents,
        keepDateCents: ways.keepDate.monthlyCents,
        keepMonthlyMonth: ways.keepMonthly.month,
      },
    ];
  });
}

/**
 * What savings goals plan to put in during `month`: their monthly amounts, for goals not
 * reached yet whose target month is not before it.
 */
export function goalsMonthlyIn(
  goals: Pick<
    Goal,
    'type' | 'targetCents' | 'targetDate' | 'startMonth' | 'accountId' | 'monthlyCents'
  >[],
  accounts: Pick<Account, 'id' | 'openingBalanceCents'>[],
  entries: BalanceEntry[],
  month: MonthKey,
): Cents {
  return goals.reduce((sum, goal) => {
    if (goal.type !== 'save' || !goal.monthlyCents || goal.targetDate < month) return sum;
    // Not started by then: nothing goes to it that month.
    if (goal.startMonth && month < goal.startMonth) return sum;
    const account = accounts.find((a) => a.id === goal.accountId);
    const saved = account ? savingsBalance(account, entries) : 0;
    return saved >= goal.targetCents ? sum : sum + goal.monthlyCents;
  }, 0);
}

/** Check-ins in a row, ending with `month` (counted only if `month` itself is checked in). */
export function checkinStreak(checkedIn: MonthKey[], month: MonthKey): number {
  const done = new Set(checkedIn);
  let count = 0;
  while (done.has(addMonthsToKey(month, -count))) count++;
  return count;
}

export interface Badge {
  title: string;
  body: string;
}

/** A small badge on the Done screen at the first check-in and at 3, 6 and 12 in a row. */
export function checkinBadge(streak: number): Badge | null {
  if (streak === 1) {
    return { title: t('checkin.firstCheckin'), body: t('checkin.firstCheckinBody') };
  }
  if (streak === 3 || streak === 6 || streak === 12 || (streak > 12 && streak % 12 === 0)) {
    return { title: t('checkin.steady'), body: t('checkin.steadyBody', { count: streak }) };
  }
  return null;
}

/** "Dec 29": when the reminder for the next check-in comes (2 days before the month ends). */
export function nextCheckinLabel(plannedMonth: MonthKey): string {
  return formatDate(parseDateKey(checkinReminderDay(plannedMonth)), t('dates.monthDay'));
}

/**
 * The check-in's question about money left (Josue's request): carry it into the month being
 * planned. Nothing is picked for the person; no pick leaves things as they are.
 */
export type CarryPick =
  { kind: 'all' } | { kind: 'amount'; cents: Cents } | { kind: 'none' } | null;

/**
 * What "Save <month> plan" leaves carried into the planned month: an amount, null for none,
 * or undefined to leave it as it is. Only money left over carries (Josue's rule: a month that
 * ended below zero never starts the next one in the red).
 */
export function carryAfterPlan(pick: CarryPick, availableCents: Cents): Cents | null | undefined {
  if (pick === null) return undefined;
  if (pick.kind === 'none') return null;
  const cents = pick.kind === 'all' ? availableCents : pick.cents;
  return cents > 0 ? cents : null;
}
