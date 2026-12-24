import { router, useNavigation } from 'expo-router';
import type { BottomTabNavigationProp } from 'expo-router/js-tabs';
import { ChartNoAxesColumn, ChevronLeft, ChevronRight, TrendingDown } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  Card,
  EmptyState,
  IconButton,
  LoadingScreen,
  Money,
  ProgressBar,
  Screen,
} from '@/components';
// Its own import: the animation library would load in every test that uses the components.
import { GlassSwitch } from '@/components/GlassSwitch';
import { HistoryGateCard, useHistoryLimits } from '@/features/pro';
import { canGoBack, firstOpenMonth, historyGate, oldestFreeMonth } from '@/lib/plans';
import { colorKeyFor } from '@/components/iconKeys';
import { DebtLine } from '@/features/debts/DebtLine';
import { debtPaymentsIn, debtRows } from '@/features/debts/logic';
import { useFeature } from '@/lib/appConfig';
import { useLargeText } from '@/lib/hooks/useLargeText';
import {
  useAccounts,
  useBalanceEntries,
  useBudgets,
  useCategories,
  useMonths,
  useRecurring,
} from '@/lib/firebase';
import {
  addMonthsToKey,
  formatMoney,
  formatMonth,
  monthInText,
  toDateKey,
  toMonthKey,
} from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';

import { CoachChips } from '@/features/coach/CoachChips';
import { activityQuestions, mostOverCategory } from '@/features/coach/logic';
import { MonthReportButton } from '@/features/report/MonthReportButton';

import { IncomeSpendingChart } from './IncomeSpendingChart';
import {
  averageLeftOver,
  budgetColors,
  categoryRows,
  chartBars,
  debtSummary,
  monthsEndingAt,
  planForMonth,
  type CategoryRow,
  spendingSlices,
} from './logic';
import { useT } from '@/lib/i18n';

import { DonutCard, SpendingDonut } from './SpendingDonut';
import { TrendsView } from './TrendsView';
import { CalendarView } from './CalendarView';

/**
 * Mockup 13: Activity. Month by month: income vs spending, each category against its plan,
 * and when the debts will be paid off. Reads the month summary docs, not every entry.
 */
export function ActivityScreen() {
  const t = useT();
  // The PDF report can be turned off on the admin dashboard.
  const monthReport = useFeature('monthReport');
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const currentMonth = toMonthKey(new Date());
  const [month, setMonth] = useState(currentMonth);
  // Josue's choice: one Activity page with a switch, "This month" or "Trends" (not a 5th tab).
  const [view, setView] = useState<'month' | 'calendar' | 'trends'>('month');
  // Josue's rule: tapping the Activity tab always lands on This month, for the current month
  // (like the scroll back to the top). Coming back from a page opened here keeps the place.
  const navigation = useNavigation<BottomTabNavigationProp<Record<string, undefined>>>();
  useEffect(
    () =>
      navigation.addListener('tabPress', () => {
        setView('month');
        setMonth(toMonthKey(new Date()));
      }),
    [navigation],
  );
  const months = useMonths(hid);
  const budgets = useBudgets(hid);
  const categories = useCategories(hid);
  const accounts = useAccounts(hid);
  const balanceEntries = useBalanceEntries(hid);
  const recurring = useRecurring(hid);
  const large = useLargeText();
  const limits = useHistoryLimits();

  if (!session) return null;
  if (!months || !categories || !budgets || !limits) return <LoadingScreen />;
  const summaries = months ?? {};
  const gate = historyGate(month, limits);
  const backOpen = canGoBack(month, limits);
  // MonthFin Free: the chart leaves out months older than the last 12.
  const oldest = oldestFreeMonth(limits.current, limits.pro);
  const shown = oldest
    ? Object.fromEntries(Object.entries(summaries).filter(([m]) => m >= oldest))
    : summaries;
  const chartMonths = monthsEndingAt(month);
  const bars = chartBars(chartMonths, shown);
  const average = averageLeftOver(chartMonths, shown);
  const rows = categoryRows(
    categories ?? [],
    planForMonth(budgets ?? [], month),
    summaries[month]?.byCategory ?? {},
  );

  const paidThisMonth = summaries[month]?.debtPaidCents ?? 0;
  const debtList = debtRows(accounts ?? [], balanceEntries ?? [], recurring ?? [], currentMonth);
  const debts = debtSummary(debtList, currentMonth);
  // "Where your debt payments went": only with 2 or more debts paid in the month shown.
  const paidByDebt = debtPaymentsIn(accounts ?? [], balanceEntries ?? [], month);
  const debtSlices =
    paidByDebt.length >= 2
      ? spendingSlices(
          paidByDebt.map(({ account, cents }) => ({
            id: account.id,
            name: account.name,
            cents,
            color: colorKeyFor({
              name: account.name,
              type: 'debt_payment',
              accountType: account.type,
            }),
          })),
          t('activity.otherCategories'),
        )
      : [];
  const hasAnything = Object.values(summaries).some((s) => s.entryCount > 0);
  const isCurrent = month === currentMonth;
  const coachQuestions = activityQuestions({
    month,
    currentMonth,
    overCategory: mostOverCategory(
      categories,
      summaries[month]?.byCategory ?? {},
      planForMonth(budgets, month),
    ),
    hasEntries: (summaries[month]?.entryCount ?? 0) > 0,
    previousHasEntries: (summaries[addMonthsToKey(month, -1)]?.entryCount ?? 0) > 0,
  });

  return (
    <Screen startOnTop underTabBar edges={['top']} contentStyle={styles.content}>
      <GlassSwitch
        accessibilityLabel={t('activity.viewSwitch')}
        options={[
          { value: 'month', label: t('activity.viewMonth') },
          { value: 'calendar', label: t('activity.viewCalendar') },
          { value: 'trends', label: t('activity.viewTrends') },
        ]}
        value={view}
        onChange={setView}
      />
      {view === 'trends' ? (
        <TrendsView
          limits={limits}
          summaries={summaries}
          categories={categories}
          budgets={budgets}
          accounts={accounts ?? []}
          balanceEntries={balanceEntries ?? []}
          recurring={recurring ?? []}
        />
      ) : (
        <>
          <View style={styles.monthRow}>
            <IconButton
              bordered
              accessibilityLabel={t('components.previousMonth')}
              // Back only to the first month that can't be opened (it says why), no further.
              onPress={() => backOpen && setMonth(addMonthsToKey(month, -1))}
              icon={
                <ChevronLeft
                  size={sizes.icon}
                  color={backOpen ? colors.ink : colors.border}
                  strokeWidth={sizes.iconStroke}
                />
              }
            />
            <AppText
              variant="h1"
              style={styles.monthTitle}
              accessibilityRole="header"
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {formatMonth(month)}
            </AppText>
            <IconButton
              bordered
              accessibilityLabel={t(isCurrent ? 'activity.currentMonth' : 'components.nextMonth')}
              onPress={() => !isCurrent && setMonth(addMonthsToKey(month, 1))}
              icon={
                <ChevronRight
                  size={sizes.icon}
                  color={isCurrent ? colors.border : colors.ink}
                  strokeWidth={sizes.iconStroke}
                />
              }
            />
          </View>

          {gate && limits ? (
            <HistoryGateCard gate={gate} limits={limits} onGoTo={setMonth} />
          ) : view === 'calendar' ? (
            <CalendarView
              hid={hid}
              month={month}
              summary={summaries[month]}
              categories={categories}
              members={session.household.members}
              startDate={
                session.household.createdAt ? toDateKey(session.household.createdAt) : null
              }
              firstOpen={firstOpenMonth(limits)}
            />
          ) : (
            <>
              {!hasAnything ? (
                <Card>
                  <EmptyState
                    icon={
                      <ChartNoAxesColumn
                        size={sizes.icon}
                        color={colors.evergreen}
                        strokeWidth={sizes.iconStroke}
                      />
                    }
                    title={t('activity.emptyTitle')}
                    body={t('activity.emptyBody')}
                  />
                </Card>
              ) : (
                <>
                  <Card style={styles.chartCard}>
                    <View style={styles.chartHeader}>
                      <AppText variant="h2" style={large ? styles.fullWidth : styles.flex}>
                        {t('activity.incomeVsSpending')}
                      </AppText>
                      <Legend color={colors.evergreen} label={t('activity.income')} />
                      <Legend color={colors.harvest} label={t('activity.spent')} />
                    </View>
                    <IncomeSpendingChart bars={bars} />
                    {average !== null ? (
                      <AppText variant="caption" color="inkMuted">
                        {t('activity.averageLeft')}{' '}
                        <AppText variant="label" color={average >= 0 ? 'evergreen' : 'overInk'}>
                          {t('common.aMonth', { amount: formatMoney(average, { whole: true }) })}
                        </AppText>
                      </AppText>
                    ) : null}
                  </Card>

                  <View style={styles.section}>
                    <AppText variant="h2" accessibilityRole="header">
                      {t('activity.byCategory')}
                    </AppText>
                    {rows.length === 0 ? (
                      <Card>
                        <AppText color="inkMuted">
                          {t('activity.noSpending', { month: monthInText(month, 'MMMM') })}
                        </AppText>
                      </Card>
                    ) : (
                      <Card flush>
                        {rows.map((row, index) => (
                          <CategoryLine
                            key={row.category.id}
                            row={row}
                            month={month}
                            divider={index > 0}
                          />
                        ))}
                      </Card>
                    )}
                    <SpendingDonut
                      categories={categories}
                      byCategory={summaries[month]?.byCategory ?? {}}
                    />
                    <CoachChips month={month} questions={coachQuestions} />
                  </View>

                  {debts ? (
                    <View style={styles.section}>
                      <AppText variant="h2" accessibilityRole="header">
                        {t('activity.debts')}
                      </AppText>
                      <Card style={styles.chartCard}>
                        <View style={styles.chartHeader}>
                          <AppText variant="h2" style={styles.flex}>
                            {t('activity.totalDebt')}
                          </AppText>
                          <Money cents={debts.leftCents} whole />
                        </View>
                      </Card>
                      <Card flush>
                        {debtList.map((row, index) => (
                          <DebtLine key={row.account.id} row={row} divider={index > 0} />
                        ))}
                      </Card>
                      <Card tone="mint" style={styles.debt}>
                        <TrendingDown
                          size={sizes.icon}
                          color={colors.evergreen}
                          strokeWidth={sizes.iconStroke}
                        />
                        <View style={styles.flex}>
                          <AppText variant="bodyStrong">
                            {debts.debtFreeMonth
                              ? t('activity.debtFreeBy', {
                                  month: monthInText(debts.debtFreeMonth),
                                })
                              : t('onboarding.ready.debtFreeNotYet')}
                          </AppText>
                          <AppText variant="caption" color="inkMuted">
                            {t('activity.leftPaid', {
                              left: formatMoney(debts.leftCents, { whole: true }),
                              paid: formatMoney(paidThisMonth, { whole: true }),
                              month: monthInText(month, 'MMMM'),
                            })}
                          </AppText>
                        </View>
                      </Card>
                      <DonutCard
                        title={t('activity.debtPaidWhere')}
                        center={t('activity.debtPaidCenter')}
                        slices={debtSlices}
                      />
                    </View>
                  ) : null}

                  {monthReport ? (
                    <MonthReportButton
                      month={month}
                      summaries={summaries}
                      categories={categories}
                      budgets={budgets}
                      accounts={accounts}
                      balanceEntries={balanceEntries}
                      recurring={recurring}
                    />
                  ) : null}
                </>
              )}
            </>
          )}
        </>
      )}
    </Screen>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legend} importantForAccessibility="no-hide-descendants">
      <View style={[styles.swatch, { backgroundColor: color }]} />
      <AppText variant="caption" color="inkMuted">
        {label}
      </AppText>
    </View>
  );
}

function CategoryLine({
  row,
  month,
  divider,
}: {
  row: CategoryRow;
  month: string;
  divider: boolean;
}) {
  const { status, category } = row;
  const planned = status.plannedCents > 0;
  const over = planned && status.actualCents > status.plannedCents;
  const tone = budgetColors(status);
  const t = useT();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={t('activity.categoryHint')}
      onPress={() =>
        router.push({ pathname: '/category/[id]', params: { id: category.id, month } })
      }
      style={({ pressed }) => [styles.line, divider && styles.divider, pressed && styles.pressed]}
    >
      <View style={styles.lineTop}>
        <AppText variant="bodyStrong" style={styles.flex} numberOfLines={1}>
          {category.name}
        </AppText>
        <AppText variant="bodyStrong" color={tone.text}>
          {formatMoney(status.actualCents, { whole: true })}
        </AppText>
        <AppText variant="caption" color={over ? 'overInk' : 'inkMuted'}>
          {!planned
            ? t('activity.noPlan')
            : over
              ? t('activity.over', { amount: formatMoney(status.diffCents, { whole: true }) })
              : t('home.ofAmount', { amount: formatMoney(status.plannedCents, { whole: true }) })}
        </AppText>
      </View>
      {planned ? <ProgressBar value={status.ratio ?? 0} tone={tone.bar} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Room at the bottom so the + button never covers the last row.
  content: { paddingBottom: sizes.fab + space.xxl },
  monthRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  monthTitle: { flex: 1, textAlign: 'center' },
  chartCard: { gap: space.md },
  chartHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.md },
  fullWidth: { flexBasis: '100%' },
  legend: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  section: { gap: space.sm },
  flex: { flex: 1, gap: 2 },
  line: { gap: space.sm, paddingHorizontal: space.lg, paddingVertical: space.md },
  lineTop: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
  pressed: { backgroundColor: colors.mintWash },
  debt: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.lg },
});
