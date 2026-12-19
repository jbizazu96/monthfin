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
import { debtBalance, isDebtAccount, monthOfDateKey, savingsBalance } from '@/lib/money';

import { planForMonth } from '@/features/activity/logic';
import { planDebts, rolloverCents, runStrategy, strategyInfo } from '@/features/debtPlan/logic';
import { monthlyPayment } from '@/features/debts/logic';
import { goalStatus } from '@/features/goals/logic';
import { useProAccess } from '@/features/pro/useProAccess';

/** Finished months sent with a question. */

/**
 * The month summary Coach answers from, built from the household's totals on this phone
 * (`buildCoachSummary`). undefined while the data loads. Totals and names; never people's
 * names or emails. With `shareNotes` ("Let Coach see notes"), also the biggest entries of
 * over-plan categories (amount and note).
 */
export function useCoachSummary(hid: string, shareNotes = false): string | undefined {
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
  // MonthFin Pro: Coach looks back 12 finished months instead of 3.
  const access = useProAccess();
  const pro = access ? hasProFeature(access, SUBSCRIPTIONS_LIVE) : false;
  // This month's entries are read only when notes are shared ('' keeps the listener idle).
  const monthEntries = useEntriesInMonth(shareNotes ? hid : '', month);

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
    (shareNotes && !monthEntries)
  ) {
    return undefined;
  }

  const planned = planForMonth(budgets, month);
  const debts = accounts.filter(isDebtAccount);
  const owed = planDebts(accounts, entries, recurring);
  const payoff = plan
    ? runStrategy(
        owed,
        plan.strategy,
        plan.extraCents + rolloverCents(accounts, entries, recurring, plan.startedOn),
        month,
      )
    : null;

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
    debts: debts
      .map((account) => ({
        name: account.name,
        balanceCents: Math.max(0, debtBalance(account, entries)),
        apr: account.interestRate,
        monthlyCents: monthlyPayment(account, recurring),
      }))
      .filter((d) => d.balanceCents > 0),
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
      };
    }),
    pastMonths: Object.entries(months)
      .filter(([key, summary]) => key < month && summary.entryCount > 0)
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, pro ? COACH_PAST_MONTHS.pro : COACH_PAST_MONTHS.free)
      .map(([key, summary]) => ({ month: key, summary })),
    entries: shareNotes
      ? (monthEntries ?? [])
          .filter((e) => e.type === 'expense' && e.categoryId)
          .map((e) => ({
            categoryName: categories.find((c) => c.id === e.categoryId)?.name ?? '',
            amountCents: e.amountCents,
            note: e.note,
          }))
      : undefined,
    debtPlan: plan
      ? debtPlanLine(
          strategyInfo(plan.strategy).name,
          plan.extraCents,
          payoff?.debtFreeMonth ?? null,
          month,
        )
      : null,
  });
}
