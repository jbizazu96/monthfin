import { FileText } from 'lucide-react-native';
import { useState } from 'react';

import { Button } from '@/components';
import { debtRows } from '@/features/debts/logic';
import { goalStatus } from '@/features/goals/logic';
import { ProSheet, useProAccess } from '@/features/pro';
import { useEntriesInMonth, useGoals } from '@/lib/firebase';
import { showNotice } from '@/lib/dialog';
import { useToday } from '@/lib/hooks/useToday';
import { addMonthsToKey, toMonthKey } from '@/lib/money';
import { hasProFeature, SUBSCRIPTIONS_LIVE } from '@/lib/plans';
import { useHousehold } from '@/lib/session';
import { colors, sizes } from '@/theme';
import type {
  Account,
  Budget,
  Category,
  Entry,
  MonthKey,
  MonthSummary,
  RecurringItem,
} from '@/types';

import { planForMonth } from '@/features/activity/logic';

import { buildMonthReport } from './logic';
import { shareMonthReport } from './shareReport';
import { useT } from '@/lib/i18n';

/**
 * Activity: "Monthly report (PDF)" for the month on screen (MonthFin Pro). Without Pro it opens
 * the subscription sheet; while subscriptions aren't live everyone can make one.
 */
export function MonthReportButton({
  month,
  summaries,
  categories,
  budgets,
  accounts,
  balanceEntries,
  recurring,
}: {
  month: MonthKey;
  summaries: Record<MonthKey, MonthSummary>;
  categories: Category[];
  budgets: Budget[];
  accounts: Account[] | undefined;
  balanceEntries: Entry[] | undefined;
  recurring: RecurringItem[] | undefined;
}) {
  const t = useT();
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const entries = useEntriesInMonth(hid, month);
  const goals = useGoals(hid);
  const access = useProAccess();
  const today = useToday();
  const [busy, setBusy] = useState(false);
  const [upgrade, setUpgrade] = useState(false);
  if (!session) return null;
  const ready = entries !== undefined && goals !== undefined && access !== undefined;

  async function make() {
    if (!session || !ready) return;
    if (!hasProFeature(access, SUBSCRIPTIONS_LIVE)) {
      setUpgrade(true);
      return;
    }
    const currentMonth = toMonthKey(new Date());
    const report = buildMonthReport({
      month,
      householdName: session.household.name,
      madeOn: today,
      summary: summaries[month],
      previous: summaries[addMonthsToKey(month, -1)],
      categories,
      planned: planForMonth(budgets, month),
      entries: entries ?? [],
      debts: debtRows(accounts ?? [], balanceEntries ?? [], recurring ?? [], currentMonth).map(
        (row) => ({
          name: row.account.name,
          leftCents: row.leftCents,
          debtFreeMonth: row.debtFreeMonth,
        }),
      ),
      goals: (goals ?? []).map((goal) => {
        const status = goalStatus(
          goal,
          accounts ?? [],
          balanceEntries ?? [],
          recurring ?? [],
          currentMonth,
        );
        return {
          name: goal.name,
          doneCents: status.doneCents,
          targetCents: status.targetCents,
          kind: goal.type,
        };
      }),
    });
    setBusy(true);
    try {
      await shareMonthReport(report);
    } catch {
      showNotice({
        tone: 'warning',
        title: t('activity.reportFailed'),
        message: t('activity.reportTryAgain'),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button
        variant="secondary"
        label={t('activity.report')}
        accessibilityHint={t('activity.reportHint')}
        loading={busy || !ready}
        onPress={() => void make()}
        icon={
          <FileText size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
        }
      />
      <ProSheet visible={upgrade} reason={{ kind: 'upgrade' }} onClose={() => setUpgrade(false)} />
    </>
  );
}
