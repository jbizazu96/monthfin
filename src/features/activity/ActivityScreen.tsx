import { router } from 'expo-router';
import { ChartNoAxesColumn, ChevronLeft, ChevronRight, TrendingDown } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  Card,
  CategoryIcon,
  EmptyState,
  IconButton,
  Money,
  ProgressBar,
  Screen,
} from '@/components';
import { BalanceChart } from '@/features/debts/BalanceChart';
import { debtRows, type DebtRow } from '@/features/debts/logic';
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

import { IncomeSpendingChart } from './IncomeSpendingChart';
import {
  averageLeftOver,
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

  if (!session) return null;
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
    <Screen edges={['top']} contentStyle={styles.content}>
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
              <AppText variant="h2" style={styles.flex}>
                Income vs spending
              </AppText>
              <Legend color={colors.evergreen} label="Income" />
              <Legend color={colors.harvest} label="Spent" />
            </View>
            <IncomeSpendingChart bars={bars} />
            {average !== null ? (
              <AppText variant="caption" color="inkMuted">
                Average left over:{' '}
                <AppText variant="label" color={average >= 0 ? 'evergreen' : 'amberInk'}>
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

/** One debt: what's left and when it'll be paid off. Opens Debt detail. */
function DebtLine({ row, divider }: { row: DebtRow; divider: boolean }) {
  const { account, leftCents, debtFreeMonth } = row;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${account.name}, ${formatMoney(leftCents, { whole: true })} left`}
      accessibilityHint="Shows this debt"
      onPress={() => router.push({ pathname: '/debts/[id]', params: { id: account.id } })}
      style={({ pressed }) => [
        styles.debtLine,
        divider && styles.divider,
        pressed && styles.pressed,
      ]}
    >
      <CategoryIcon type="debt_payment" name={account.name} accountType={account.type} />
      <View style={styles.flex}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {account.name}
        </AppText>
        <AppText variant="caption" color="inkMuted">
          {leftCents <= 0
            ? 'Paid off'
            : debtFreeMonth
              ? `Debt-free ${formatMonth(debtFreeMonth, 'MMM yyyy')}`
              : 'No payoff date yet'}
        </AppText>
      </View>
      <Money cents={leftCents} whole />
      <ChevronRight size={sizes.icon} color={colors.inkMuted} strokeWidth={sizes.iconStroke} />
    </Pressable>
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
  const over = status.state === 'over';
  const planned = status.plannedCents > 0;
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
        <AppText variant="bodyStrong">{formatMoney(status.actualCents, { whole: true })}</AppText>
        <AppText variant="caption" color={over ? 'amberInk' : 'inkMuted'}>
          {!planned
            ? 'no plan'
            : over
              ? `${formatMoney(status.diffCents, { whole: true })} over`
              : `of ${formatMoney(status.plannedCents, { whole: true })}`}
        </AppText>
      </View>
      {planned ? (
        <ProgressBar
          value={status.ratio ?? 0}
          tone={over ? 'amber' : status.state === 'heads_up' ? 'harvest' : 'evergreen'}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Room at the bottom so the + button never covers the last row.
  content: { paddingBottom: sizes.fab + space.xxl },
  monthRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  monthTitle: { flex: 1, textAlign: 'center' },
  chartCard: { gap: space.md },
  chartHeader: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  legend: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  section: { gap: space.sm },
  flex: { flex: 1, gap: 2 },
  line: { gap: space.sm, paddingHorizontal: space.lg, paddingVertical: space.md },
  lineTop: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
  pressed: { backgroundColor: colors.mintWash },
  debtLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 56,
  },
  debt: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.lg },
});
