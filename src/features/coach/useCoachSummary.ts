import { buildCoachSummary, COACH_PAST_MONTHS, debtPlanLine } from '@/lib/coach';
import { hasProFeature, SUBSCRIPTIONS_LIVE } from '@/lib/plans';
import {
  useAccounts,
  useBalanceEntries,
  useBudgets,
  useCategories,
  useDebtPlan,
  useEntriesInMonth,
  useGoals,
  useMonth,
  useMonths,
  useRecurring,
} from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import {
  addMonthsToKey,
  monthOfDateKey,
  savingsBalance,
  toDateKey,
  progressPercent,
} from '@/lib/money';
import { useHousehold } from '@/lib/session';

import {
  calendarWeeks,
  noSpendCount,
  spendingPattern,
  upcomingByDay,
} from '@/features/activity/calendar';
import { debtSummary, planForMonth } from '@/features/activity/logic';
import { biggestChanges, extraPaydayMonths } from '@/features/activity/trends';
import { billsForMonth } from '@/features/bills/logic';
import { planDebts, planSteps, rolloverCents, runStrategy } from '@/features/debtPlan/logic';
import { debtRows, monthlyPayment } from '@/features/debts/logic';
import { goalStatus } from '@/features/goals/logic';
import { useProAccess } from '@/features/pro/useProAccess';

/** Finished months sent with a question. */

/**
 * The month summary Coach answers from, built from the household's totals on this phone
 * (`buildCoachSummary`). undefined while the data loads. Totals and names; never people's
 * names or emails. Also the biggest entries of over-plan categories (amount and note), bills
 * not paid yet this month (name, amount, due date), paydays to come (dates only), and a few
 * facts from Activity's Calendar and Trends (no-spend days, weekday pattern, biggest changes,
 * months with an extra payday).
 */
export function useCoachSummary(hid: string): string | undefined {
  const today = useToday();
  const month = monthOfDateKey(today);
  const totals = useMonth(hid, month);
  const months = useMonths(hid);
  const budgets = useBudgets(hid);
  const categories = useCategories(hid);
  const accounts = useAccounts(hid);
  const entries = useBalanceEntries(hid);
  const recurring = useRecurring(hid);
  const goals = useGoals(hid);
  const plan = useDebtPlan(hid);
  // MonthFin Pro: Coach sees every month logged; Essential its last 12 months.
  const access = useProAccess();
  const pro = access ? hasProFeature(access, SUBSCRIPTIONS_LIVE) : false;
  // This month's entries, for the biggest ones of over-plan categories and their notes.
  const monthEntries = useEntriesInMonth(hid, month);
  // The two months before, for no-spend days last month and the weekday pattern (like the Calendar).
  const lastMonth = addMonthsToKey(month, -1);
  const beforeEntries = useEntriesInMonth(hid, lastMonth);
  const twoBeforeEntries = useEntriesInMonth(hid, addMonthsToKey(month, -2));
  const createdAt = useHousehold()?.household.createdAt;

  if (
    totals === undefined ||
    !months ||
    !budgets ||
    !categories ||
    !accounts ||
    !entries ||
    !recurring ||
    !goals ||
    plan === undefined ||
    !monthEntries ||
    !beforeEntries ||
    !twoBeforeEntries
  ) {
    return undefined;
  }

  const planned = planForMonth(budgets, month);
  // Debts as Activity shows them: what's really paid lately and the debt-free month at that pace.
  const rows = debtRows(accounts, entries, recurring, month).filter((r) => r.leftCents > 0);
  const owed = planDebts(accounts, entries, recurring);
  const planExtra = plan
    ? plan.extraCents + rolloverCents(accounts, entries, recurring, plan.startedOn)
    : 0;
  const payoff = plan ? runStrategy(owed, plan.strategy, planExtra, month) : null;

  // The day the budget started: no "nothing spent" days before it (as on the Calendar).
  const startDate = createdAt ? toDateKey(createdAt) : null;
  const noSpendIn = (m: typeof month, list: typeof monthEntries) =>
    noSpendCount(
      calendarWeeks({ month: m, entries: list, recurring, today, startDate, weekStartsOn: 0 }),
    );
  const pattern = spendingPattern([...monthEntries, ...beforeEntries, ...twoBeforeEntries], today);

  return buildCoachSummary({
    today,
    month,
    totals,
    categories: categories
      .filter((c) => c.kind === 'expense')
      .map((c) => ({
        name: c.name,
        actualCents: totals?.byCategory[c.id] ?? 0,
        plannedCents: planned[c.id] ?? 0,
      })),
    debts: rows.map((row) => ({
      name: row.account.name,
      balanceCents: row.leftCents,
      apr: row.account.interestRate,
      monthlyCents: monthlyPayment(row.account, recurring),
      paidCents: row.real ? row.paceCents : null,
      paidOffPercent: progressPercent(row.share),
      debtFreeMonth: row.debtFreeMonth,
    })),
    debtFreeMonth: rows.length > 0 ? (debtSummary(rows, month)?.debtFreeMonth ?? null) : undefined,
    savings: accounts
      .filter((a) => a.type === 'savings')
      .map((a) => ({ name: a.name, balanceCents: Math.max(0, savingsBalance(a, entries)) })),
    goals: goals.map((goal) => {
      const status = goalStatus(goal, accounts, entries, recurring, month);
      return {
        name: goal.name,
        type: goal.type,
        doneCents: status.doneCents,
        targetCents: goal.targetCents,
        targetMonth: goal.targetDate,
        ...(status.progress?.notStarted && goal.startMonth ? { startMonth: goal.startMonth } : {}),
        monthDueCents: status.progress?.dueCents,
        monthAddedCents: status.progress?.addedCents,
      };
    }),
    pastMonths: Object.entries(months)
      // MonthFin Pro: every month logged; Essential: its 12 months of history (this one included).
      .filter(
        ([key, summary]) =>
          key < month &&
          summary.entryCount > 0 &&
          (pro || key >= addMonthsToKey(month, -COACH_PAST_MONTHS.essential)),
      )
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([key, summary]) => ({ month: key, summary })),
    categoryNames: Object.fromEntries(
      categories.filter((c) => c.kind === 'expense').map((c) => [c.id, c.name]),
    ),
    entries: monthEntries
      .filter((e) => e.type === 'expense' && e.categoryId)
      .map((e) => ({
        categoryName: categories.find((c) => c.id === e.categoryId)?.name ?? '',
        amountCents: e.amountCents,
        note: e.note,
      })),
    // Bills not paid yet (late ones too) and paydays to come: the Calendar's rules.
    coming: {
      bills: billsForMonth(recurring, monthEntries, month, today)
        .filter((line) => line.state !== 'paid')
        .map((line) => ({
          name: line.item.name,
          date: line.date,
          amountCents: line.amountCents,
          late: line.state === 'late',
        })),
      paydays: Object.entries(upcomingByDay(recurring, month, today))
        .filter(([, list]) => list.some((u) => u.kind === 'payday'))
        .map(([date]) => date)
        .sort(),
    },
    // Activity's Calendar and Trends in a few facts (no names: paychecks are named after people).
    patterns: {
      noSpend: startDate
        ? {
            days: noSpendIn(month, monthEntries),
            lastMonthDays: startDate < `${month}-01` ? noSpendIn(lastMonth, beforeEntries) : null,
          }
        : undefined,
      weekday: pattern ? { day: pattern.weekday, share: pattern.share } : null,
      changes: biggestChanges(
        categories,
        Object.keys(months).filter((key) => key < month),
        months,
      ).map((c) => ({
        name: c.name,
        month: c.month,
        lastCents: c.lastCents,
        usualCents: c.usualCents,
      })),
      extraPaydays: extraPaydayMonths(recurring, month).map((e) => ({
        count: e.count,
        months: e.months,
      })),
    },
    debtPlanSteps: payoff ? planSteps(payoff, planExtra, month) : undefined,
    debtPlan: plan
      ? debtPlanLine(
          // English always, like the rest of the summary.
          plan.strategy === 'snowball' ? 'Snowball' : 'Avalanche',
          plan.extraCents,
          payoff?.debtFreeMonth ?? null,
          month,
        )
      : null,
  });
}
