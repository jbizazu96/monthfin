import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Card,
  LoadingScreen,
  Money,
  NavHeader,
  ProgressBar,
  Screen,
  ViewMore,
} from '@/components';
import { HistoryGateCard, useHistoryLimits } from '@/features/pro';
import { historyGate } from '@/lib/plans';
import { EntryRow, entryNames } from '@/features/entries/EntryRow';
import {
  useAccounts,
  useBudgets,
  useCategories,
  useEntriesInMonth,
  useMonths,
} from '@/lib/firebase';
import { usePaged } from '@/lib/hooks/usePaged';
import { useToday } from '@/lib/hooks/useToday';
import { categoryStatus, formatMoney, formatMonth, isValidMonthKey, toMonthKey } from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { goBack } from '@/lib/navigation';
import { space } from '@/theme';

import { budgetColors, categoryAverage, daysLeftInMonth, planForMonth } from './logic';
import { useT } from '@/lib/i18n';

/**
 * Mockup 26: Category detail, opened from Activity: spent vs plan for one month, a gentle note
 * when over (in red, like everywhere), and the category's entries. The numbers here are read only
 * (plans change in the monthly check-in), but tapping an entry opens Edit entry (mockup 27).
 */
export function CategoryScreen() {
  const t = useT();
  const params = useLocalSearchParams<{ id: string; month?: string }>();
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const today = useToday();
  const month =
    params.month && isValidMonthKey(params.month) ? params.month : toMonthKey(new Date());
  const categoryId = params.id ?? '';
  const categories = useCategories(hid);
  const accounts = useAccounts(hid);
  const months = useMonths(hid);
  const budgets = useBudgets(hid);
  const entries = useEntriesInMonth(hid, month, categoryId);
  const paged = usePaged(entries ?? [], `${month}|${categoryId}`);
  const limits = useHistoryLimits();

  if (!session) return null;
  if (!categories || !months || !budgets || !limits) return <LoadingScreen />;
  const gate = historyGate(month, limits);
  const category = categories?.find((c) => c.id === categoryId);
  const plan = planForMonth(budgets ?? [], month);
  const spent = months?.[month]?.byCategory[categoryId] ?? 0;
  const status = categoryStatus(plan[categoryId] ?? 0, spent);
  const daysLeft = daysLeftInMonth(month, today);
  const average = categoryAverage(categoryId, month, months ?? {});
  const names = entryNames(categories ?? [], accounts ?? [], session.household.members);
  const list = entries ?? [];
  const name = category?.name ?? t('activity.category');

  const over = status.state === 'over' && status.plannedCents > 0;
  const tone = budgetColors(status);
  const statusLine = over
    ? daysLeft
      ? t('activity.overDays', {
          amount: formatMoney(status.diffCents, { whole: true }),
          count: daysLeft,
        })
      : t('activity.over', { amount: formatMoney(status.diffCents, { whole: true }) })
    : status.plannedCents > 0
      ? daysLeft
        ? t('activity.leftDays', {
            amount: formatMoney(status.remainingCents, { whole: true }),
            count: daysLeft,
          })
        : t('activity.left', { amount: formatMoney(status.remainingCents, { whole: true }) })
      : t('activity.noPlanYet');

  return (
    <Screen>
      <NavHeader
        title={`${name} · ${formatMonth(month, 'MMMM')}`}
        left={{ label: t('components.tabActivity'), onPress: () => goBack('/activity') }}
      />

      {gate && limits ? (
        <HistoryGateCard
          gate={gate}
          limits={limits}
          onGoTo={(m) => router.setParams({ month: m })}
        />
      ) : (
        <>
          <Card style={styles.summary}>
            <View style={styles.topLine}>
              <Money cents={spent} whole variant="h1" color={tone.text} />
              {status.plannedCents > 0 ? (
                <AppText color="inkMuted">
                  {t('activity.ofPlanned', {
                    amount: formatMoney(status.plannedCents, { whole: true }),
                  })}
                </AppText>
              ) : null}
            </View>
            {status.plannedCents > 0 ? (
              <ProgressBar
                value={status.ratio ?? 0}
                tone={tone.bar}
                accessibilityLabel={t('activity.barLabel', {
                  name,
                  spent: formatMoney(spent),
                  planned: formatMoney(status.plannedCents),
                })}
              />
            ) : null}
            <AppText variant="label" color={over ? 'overInk' : 'evergreen'}>
              {statusLine}
            </AppText>
            {average !== null ? (
              <AppText variant="caption" color="inkMuted">
                {t('activity.averageFor', { name, amount: formatMoney(average, { whole: true }) })}
              </AppText>
            ) : null}
          </Card>

          <View style={styles.header}>
            <AppText variant="h2" accessibilityRole="header">
              {t('activity.entries')}
            </AppText>
            <AppText variant="caption" color="inkMuted">
              {t('activity.thisMonth', { count: list.length })}
            </AppText>
          </View>
          {list.length === 0 ? (
            <Card>
              <AppText color="inkMuted">{t('activity.nothingIn', { name })}</AppText>
            </Card>
          ) : (
            <Card flush>
              {paged.shown.map((entry, index) => (
                <EntryRow key={entry.id} entry={entry} names={names} divider={index > 0} showDate />
              ))}
              <ViewMore hidden={paged.hidden} onPress={paged.showMore} />
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: { gap: space.md },
  topLine: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  flex: { flex: 1, gap: space.xs + 2 },
  header: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
});
