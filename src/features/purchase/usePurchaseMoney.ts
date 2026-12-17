import { goalsMonthlyIn, planTotals } from '@/features/checkin/logic';
import { planForMonth } from '@/features/activity/logic';
import {
  useAccounts,
  useBalanceEntries,
  useBudgets,
  useCategories,
  useGoals,
  useMonths,
  useRecurring,
} from '@/lib/firebase';
import { addMonthsToKey, toMonthKey, usualMoneyLeft } from '@/lib/money';
import type { Budget, Category, Cents, MonthKey, MonthSummary } from '@/types';

export interface PurchaseMoney {
  currentMonth: MonthKey;
  /** Money usually left in a month, before savings. */
  usualLeftCents: Cents;
  /** 'history': the last finished months. 'plan': no finished month yet, so the plan. */
  basedOn: 'history' | 'plan';
  /** How many finished months it averages (history only). */
  months: number;
  /** What savings goals already take each month, counted first. */
  committedCents: Cents;
  categories: Category[];
  summaries: Record<MonthKey, MonthSummary>;
  budgets: Budget[];
  /** Next month's plan (trims change it). */
  nextPlan: Record<string, Cents>;
}

/**
 * What the Big purchase planner checks against: the family's own finished months, or the plan
 * (paychecks minus planned spending and debt payments) when there is no finished month yet.
 * Undefined while loading.
 */
export function usePurchaseMoney(hid: string): PurchaseMoney | undefined {
  const summaries = useMonths(hid);
  const budgets = useBudgets(hid);
  const categories = useCategories(hid);
  const recurring = useRecurring(hid);
  const goals = useGoals(hid);
  const accounts = useAccounts(hid);
  const entries = useBalanceEntries(hid);
  if (!summaries || !budgets || !categories || !recurring || !goals || !accounts || !entries) {
    return undefined;
  }
  const currentMonth = toMonthKey(new Date());
  const nextMonth = addMonthsToKey(currentMonth, 1);
  const nextPlan = planForMonth(budgets, nextMonth);
  const usual = usualMoneyLeft(summaries, currentMonth);
  const fromPlan = planTotals({
    plan: nextPlan,
    recurring,
    month: nextMonth,
    fallbackIncomeCents: summaries[currentMonth]?.incomeCents ?? 0,
  }).leftCents;
  return {
    currentMonth,
    usualLeftCents: usual.months > 0 ? usual.averageCents : fromPlan,
    basedOn: usual.months > 0 ? 'history' : 'plan',
    months: usual.months,
    committedCents: goalsMonthlyIn(goals, accounts, entries, nextMonth),
    categories,
    summaries,
    budgets,
    nextPlan,
  };
}
