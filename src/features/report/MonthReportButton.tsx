import { Download, FileText } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components';
import { debtRows } from '@/features/debts/logic';
import { goalStatus } from '@/features/goals/logic';
import { ProSheet, useProAccess } from '@/features/pro';
import { useEntriesInMonth, useGoals } from '@/lib/firebase';
import { showNotice } from '@/lib/dialog';
import { useToday } from '@/lib/hooks/useToday';
import { addMonthsToKey, monthInText, toMonthKey } from '@/lib/money';
import { hasProFeature, SUBSCRIPTIONS_LIVE } from '@/lib/plans';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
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
import { possessive, useT } from '@/lib/i18n';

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

  // "Your December report"; in French "Votre rapport de décembre" / "d’avril".
  const monthName = monthInText(month, 'MMMM');
  const title = t('activity.reportTitle', { month: monthName, whose: possessive(monthName) });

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
    <View style={styles.section}>
      <AppText variant="h2" accessibilityRole="header">
        {t('activity.reportHeading')}
      </AppText>
      {/* A card that reads as something to tap: what it is, what you get, and "Get PDF". */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityHint={t('activity.reportHint')}
        accessibilityState={{ busy: busy || !ready }}
        onPress={() => void make()}
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      >
        <View style={styles.icon}>
          <FileText size={sizes.icon} color={colors.white} strokeWidth={sizes.iconStroke} />
        </View>
        <View style={styles.text}>
          <AppText variant="bodyStrong">{title}</AppText>
          <AppText variant="caption" color="inkMuted">
            {t('activity.reportBody')}
          </AppText>
        </View>
        <View style={styles.pill}>
          {busy || !ready ? (
            <ActivityIndicator color={colors.white} size="small" />
          ) : (
            <>
              <Download size={16} color={colors.white} strokeWidth={sizes.iconStroke} />
              <AppText variant="label" color="white">
                {t('activity.reportGet')}
              </AppText>
            </>
          )}
        </View>
      </Pressable>
      <ProSheet visible={upgrade} reason={{ kind: 'upgrade' }} onClose={() => setUpgrade(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
  card: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.evergreen,
    backgroundColor: colors.mintWash,
  },
  pressed: { opacity: 0.85 },
  icon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.evergreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, minWidth: 160, gap: 2 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 36,
    minWidth: 92,
    justifyContent: 'center',
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: colors.evergreen,
  },
});
