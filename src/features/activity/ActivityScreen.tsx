import { router } from 'expo-router';
import { ChartNoAxesColumn, ChevronLeft, ChevronRight, TrendingDown } from 'lucide-react-native';
import { useState } from 'react';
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
import { BalanceChart } from '@/features/debts/BalanceChart';
import { DebtLine } from '@/features/debts/DebtLine';
import { debtRows } from '@/features/debts/logic';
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
  monthOfDateKey,
  toMonthKey,
  totalDebtHistory,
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
} from './logic';

/**
 * Mockup 13: Activity. Month by month: income vs spending, each category against its plan,
 * and when the debts will be paid off. Reads the month summary docs, not every entry.
 */
export function ActivityScreen() {
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const currentMonth = toMonthKey(new Date());
  const [month, setMonth] = useState(currentMonth);
  const months = useMonths(hid);
  const budgets = useBudgets(hid);
  const categories = useCategories(hid);
  const accounts = useAccounts(hid);
  const balanceEntries = useBalanceEntries(hid);
  const recurring = useRecurring(hid);
  const large = useLargeText();

  if (!session) return null;
  if (!months || !categories || !budgets) return <LoadingScreen />;
  const summaries = months ?? {};
  const chartMonths = monthsEndingAt(month);
  const bars = chartBars(chartMonths, summaries);
  const average = averageLeftOver(chartMonths, summaries);
  const rows = categoryRows(
    categories ?? [],
    planForMonth(budgets ?? [], month),
    summaries[month]?.byCategory ?? {},
  );
  const debts = debtSummary(accounts ?? [], balanceEntries ?? [], currentMonth);
  const paidThisMonth = summaries[month]?.debtPaidCents ?? 0;
  const debtList = debtRows(accounts ?? [], balanceEntries ?? [], recurring ?? [], currentMonth);
  // Total debt at each month end, starting when the first debt was added.
  const firstDebtMonth = debtList.map((row) => monthOfDateKey(row.account.openedOn)).sort()[0];
  const debtMonths = chartMonths.filter((m) => firstDebtMonth && m >= firstDebtMonth);
  const debtHistory = totalDebtHistory(accounts ?? [], balanceEntries ?? [], debtMonths);
  const hasAnything = Object.values(summaries).some((s) => s.entryCount > 0);
  const isCurrent = month === currentMonth;

  return (
    <Screen startOnTop edges={['top']} contentStyle={styles.content}>
      <View style={styles.monthRow}>
        <IconButton
          bordered
          accessibilityLabel="Previous month"
          onPress={() => setMonth(addMonthsToKey(month, -1))}
          icon={<ChevronLeft size={sizes.icon} color={colors.ink} strokeWidth={sizes.iconStroke} />}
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
          accessibilityLabel={isCurrent ? 'This is the current month' : 'Next month'}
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
            title="Nothing to show yet"
            body="Once you log a few entries, you’ll see income vs spending and how each category is doing."
          />
        </Card>
      ) : (
        <>
          <Card style={styles.chartCard}>
            <View style={styles.chartHeader}>
              <AppText variant="h2" style={large ? styles.fullWidth : styles.flex}>
                Income vs spending
              </AppText>
              <Legend color={colors.evergreen} label="Income" />
              <Legend color={colors.harvest} label="Spent" />
            </View>
            <IncomeSpendingChart bars={bars} />
            {average !== null ? (
              <AppText variant="caption" color="inkMuted">
                Average left over:{' '}
                <AppText variant="label" color={average >= 0 ? 'evergreen' : 'overInk'}>
                  {formatMoney(average, { whole: true })} a month
                </AppText>
              </AppText>
            ) : null}
          </Card>

          <View style={styles.section}>
            <AppText variant="h2" accessibilityRole="header">
              Budget by category
            </AppText>
            {rows.length === 0 ? (
              <Card>
                <AppText color="inkMuted">
                  No spending or plans for {formatMonth(month, 'MMMM')}.
                </AppText>
              </Card>
            ) : (
              <Card flush>
                {rows.map((row, index) => (
                  <CategoryLine key={row.category.id} row={row} month={month} divider={index > 0} />
                ))}
              </Card>
            )}
            <CoachChips
              month={month}
              questions={activityQuestions({
                month,
                currentMonth,
                overCategory: mostOverCategory(
                  categories,
                  summaries[month]?.byCategory ?? {},
                  planForMonth(budgets, month),
                ),
                hasEntries: (summaries[month]?.entryCount ?? 0) > 0,
                previousHasEntries: (summaries[addMonthsToKey(month, -1)]?.entryCount ?? 0) > 0,
              })}
            />
          </View>

          {debts ? (
            <View style={styles.section}>
              <AppText variant="h2" accessibilityRole="header">
                Debts
              </AppText>
              <Card style={styles.chartCard}>
                <View style={styles.chartHeader}>
                  <AppText variant="h2" style={styles.flex}>
                    Total debt
                  </AppText>
                  <Money cents={debts.leftCents} whole />
                </View>
                {debtHistory.length >= 2 ? (
                  <BalanceChart balances={debtHistory} label="Total debt by month" />
                ) : (
                  <AppText variant="caption" color="inkMuted">
                    Your debt line starts next month, once there are two months to compare.
                  </AppText>
                )}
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
                      ? `Debt-free by ${formatMonth(debts.debtFreeMonth)}`
                      : 'Debt-free date: not yet'}
                  </AppText>
                  <AppText variant="caption" color="inkMuted">
                    {formatMoney(debts.leftCents, { whole: true })} left · paid{' '}
                    {formatMoney(paidThisMonth, { whole: true })} in {formatMonth(month, 'MMMM')}
                  </AppText>
                </View>
              </Card>
            </View>
          ) : null}

          <MonthReportButton
            month={month}
            summaries={summaries}
            categories={categories}
            budgets={budgets}
            accounts={accounts}
            balanceEntries={balanceEntries}
            recurring={recurring}
          />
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
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Shows this category's entries"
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
            ? 'no plan'
            : over
              ? `${formatMoney(status.diffCents, { whole: true })} over`
              : `of ${formatMoney(status.plannedCents, { whole: true })}`}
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
