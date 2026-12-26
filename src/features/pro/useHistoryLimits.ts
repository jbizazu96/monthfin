import { useMonths } from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import { monthOfDateKey, toMonthKey } from '@/lib/money';
import { hasProFeature, startMonth, SUBSCRIPTIONS_LIVE, type HistoryLimits } from '@/lib/plans';
import { useHousehold } from '@/lib/session';

import { useProAccess } from './useProAccess';

/**
 * How far back this person can look (Josue's rule): never before they started with MonthFin,
 * and MonthFin Essential only the last 12 months (Pro: all history). Nothing is deleted; totals,
 * balances and the CSV export always count everything. undefined while loading.
 */
export function useHistoryLimits(): HistoryLimits | undefined {
  const session = useHousehold();
  const months = useMonths(session?.household.id ?? '');
  const access = useProAccess();
  const today = useToday();
  if (!session || !months || !access) return undefined;
  const current = monthOfDateKey(today);
  const created = session.household.createdAt ? toMonthKey(session.household.createdAt) : null;
  const withEntries = Object.entries(months)
    .filter(([, summary]) => summary.entryCount > 0)
    .map(([month]) => month);
  return {
    current,
    start: startMonth(created, withEntries) ?? current,
    pro: hasProFeature(access, SUBSCRIPTIONS_LIVE),
  };
}
