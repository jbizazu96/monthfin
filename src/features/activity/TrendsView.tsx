import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Card, Money, OptionField } from '@/components';
import { BalanceChart } from '@/features/debts/BalanceChart';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { useT } from '@/lib/i18n';
import {
  formatMoney,
  isDebtAccount,
  monthInText,
  totalDebtHistory,
  totalSavingsHistory,
  type DatedBalanceEntry,
} from '@/lib/money';
import { firstOpenMonth, type HistoryLimits } from '@/lib/plans';
import { colors, space } from '@/theme';
import type { Account, Budget, Category, MonthKey, MonthSummary } from '@/types';

import { CategoryTrendChart } from './CategoryTrendChart';
import { busiestCategory, categoryTrend, trendMonths } from './logic';

/**
 * Activity's "Trends" (Josue's choice: a switch at the top of Activity, not a tab): how money
 * moves over time. One category's spending against its plan, savings, and total debt, over the
 * last 12 months (fewer when the person started later; MonthFin Free never looks past 12).
 */
export function TrendsView({
  limits,
  summaries,
  categories,
  budgets,
  accounts,
  balanceEntries,
}: {
  limits: HistoryLimits;
  summaries: Record<MonthKey, MonthSummary>;
  categories: Category[];
  budgets: Budget[];
  accounts: Account[];
  balanceEntries: DatedBalanceEntry[];
}) {
  const t = useT();
  const large = useLargeText();
  const months = trendMonths(limits.current, firstOpenMonth(limits));
  const spendingCategories = categories.filter((c) => c.kind === 'expense');
  const [picked, setPicked] = useState<string | null>(null);
  // Starts on the category with the most spending (or the first one, before anything is spent).
  const categoryId =
    picked ?? busiestCategory(categories, months, summaries) ?? spendingCategories[0]?.id;
  const category = spendingCategories.find((c) => c.id === categoryId);
  const bars = category ? categoryTrend(category.id, months, summaries, budgets) : [];
  const averageCents = bars.length
    ? Math.round((bars.reduce((sum, bar) => sum + bar.spent, 0) * 100) / bars.length)
    : 0;
  const hasSavings = accounts.some((a) => a.type === 'savings');
  const savings = totalSavingsHistory(accounts, balanceEntries, months);
  const hasDebts = accounts.some(isDebtAccount);
  const debts = totalDebtHistory(accounts, balanceEntries, months);
  const few = months.length < 2;

  return (
    <View style={styles.list}>
      <AppText color="inkMuted">
        {months.length >= 12
          ? t('activity.trendsLast12')
          : t('activity.trendsSince', { month: monthInText(months[0] ?? limits.current) })}
      </AppText>
      {few ? (
        <Card tone="mint">
          <AppText>{t('activity.trendsFew')}</AppText>
        </Card>
      ) : null}

      {/* One month is not a trend yet: the note above says when the charts start. */}
      {few ? null : (
        <Card style={styles.card}>
          <View style={[styles.header, large && styles.headerStacked]}>
            <AppText variant="h2" style={styles.flex} accessibilityRole="header">
              {t('activity.trendCategory')}
            </AppText>
            <View style={styles.legend}>
              <Legend color={colors.evergreen} label={t('activity.plan')} />
              <Legend color={colors.harvest} label={t('activity.spent')} />
            </View>
          </View>
          <OptionField<string>
            label={t('activity.category')}
            value={category?.id ?? null}
            placeholder={t('activity.pickCategory')}
            options={spendingCategories.map((c) => ({ value: c.id, label: c.name }))}
            onChange={setPicked}
          />
          {category ? (
            <>
              <CategoryTrendChart name={category.name} bars={bars} />
              <AppText variant="caption" color="inkMuted">
                {t('activity.trendAverage', { amount: formatMoney(averageCents, { whole: true }) })}
              </AppText>
            </>
          ) : null}
        </Card>
      )}

      <Card style={styles.card}>
        <View style={styles.header}>
          <AppText variant="h2" style={styles.flex} accessibilityRole="header">
            {t('activity.trendSavings')}
          </AppText>
          {hasSavings ? <Money cents={savings[savings.length - 1] ?? 0} whole /> : null}
        </View>
        {!hasSavings ? (
          <AppText color="inkMuted">{t('activity.trendNoSavings')}</AppText>
        ) : few ? null : (
          <BalanceChart balances={savings} label={t('activity.trendSavingsLabel')} />
        )}
      </Card>

      <Card style={styles.card}>
        <View style={styles.header}>
          <AppText variant="h2" style={styles.flex} accessibilityRole="header">
            {t('activity.totalDebt')}
          </AppText>
          {hasDebts ? <Money cents={debts[debts.length - 1] ?? 0} whole /> : null}
        </View>
        {!hasDebts ? (
          <AppText color="inkMuted">{t('activity.trendNoDebts')}</AppText>
        ) : few ? null : (
          <BalanceChart balances={debts} label={t('activity.totalByMonth')} />
        )}
      </Card>
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <AppText variant="caption" color="inkMuted">
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.lg },
  card: { gap: space.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  headerStacked: { flexDirection: 'column', alignItems: 'flex-start' },
  flex: { flex: 1 },
  legend: { flexDirection: 'row', gap: space.md },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  dot: { width: 10, height: 10, borderRadius: 3 },
});
