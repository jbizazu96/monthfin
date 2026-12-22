import { Banknote, TrendingDown, TrendingUp } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Card, Money, OptionField } from '@/components';
import { CoachChips } from '@/features/coach/CoachChips';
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
import { colors, radius, sizes, space } from '@/theme';
import type { Account, Budget, Category, MonthKey, MonthSummary, RecurringItem } from '@/types';

import { CategoryTrendChart } from './CategoryTrendChart';
import { busiestCategory, categoryTrend, trendMonths } from './logic';
import { MoneyLeftChart } from './MoneyLeftChart';
import {
  biggestChanges,
  extraPaydayMonths,
  keptToPlan,
  moneyLeftByMonth,
  netWorthHistory,
} from './trends';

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
  recurring,
}: {
  limits: HistoryLimits;
  summaries: Record<MonthKey, MonthSummary>;
  categories: Category[];
  budgets: Budget[];
  accounts: Account[];
  balanceEntries: DatedBalanceEntry[];
  recurring: RecurringItem[];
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
  // Months that are over (this one is still going).
  const finished = months.filter((m) => m < limits.current);
  const changes = biggestChanges(categories, finished, summaries);
  const left = moneyLeftByMonth(months, summaries);
  const averageLeft = Math.round(left.reduce((sum, m) => sum + m.cents, 0) / (left.length || 1));
  const kept = finished
    .map((m) => ({ month: m, kept: keptToPlan(m, budgets, summaries) }))
    .filter((m): m is { month: MonthKey; kept: boolean } => m.kept !== null);
  const keptCount = kept.filter((m) => m.kept).length;
  const netWorth = netWorthHistory(savings, debts);
  const extra = extraPaydayMonths(recurring, limits.current);
  const thisYear = limits.current.slice(0, 4);
  // "January, July and December", with the year only when it isn't this one.
  const monthList = (list: MonthKey[]) => {
    const names = list.map((m) => monthInText(m, m.startsWith(thisYear) ? 'MMMM' : 'MMMM yyyy'));
    return names.length < 2
      ? (names[0] ?? '')
      : `${names.slice(0, -1).join(', ')}${t('activity.listAnd')}${names[names.length - 1]}`;
  };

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

      {changes.length > 0 ? (
        <Card style={styles.card}>
          <View>
            <AppText variant="h2" accessibilityRole="header">
              {t('activity.changesTitle')}
            </AppText>
            <AppText variant="caption" color="inkMuted">
              {t('activity.changesNote', { month: monthInText(changes[0]!.month, 'MMMM') })}
            </AppText>
          </View>
          {changes.map((change) => {
            const less = change.changeCents < 0;
            const Icon = less ? TrendingDown : TrendingUp;
            return (
              <View key={change.categoryId} style={styles.change} accessible>
                <View style={[styles.changeIcon, less ? styles.mint : styles.neutral]}>
                  <Icon
                    size={sizes.iconSmall}
                    color={less ? colors.evergreen : colors.inkMuted}
                    strokeWidth={sizes.iconStroke}
                  />
                </View>
                <View style={styles.flex}>
                  <AppText variant="bodyStrong">{change.name}</AppText>
                  <AppText variant="caption" color={less ? 'evergreen' : 'inkMuted'}>
                    {t(less ? 'activity.changeDown' : 'activity.changeUp', {
                      share: Math.round(Math.abs(change.share) * 100),
                      amount: formatMoney(Math.abs(change.changeCents), { whole: true }),
                    })}
                  </AppText>
                </View>
              </View>
            );
          })}
        </Card>
      ) : null}

      {few ? null : (
        <Card style={styles.card}>
          <AppText variant="h2" accessibilityRole="header">
            {t('activity.leftByMonth')}
          </AppText>
          <MoneyLeftChart bars={left} />
          <AppText variant="caption" color="inkMuted">
            {t('activity.averageLeft')}{' '}
            <AppText variant="label" color={averageLeft >= 0 ? 'evergreen' : 'overInk'}>
              {t('common.aMonth', { amount: formatMoney(averageLeft, { whole: true }) })}
            </AppText>
          </AppText>
        </Card>
      )}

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

      {kept.length > 0 ? (
        <Card style={styles.card}>
          <AppText variant="h2" accessibilityRole="header">
            {t('activity.keptTitle')}
          </AppText>
          <AppText>{t('activity.keptCount', { count: kept.length, kept: keptCount })}</AppText>
          <View style={styles.keptRow} importantForAccessibility="no-hide-descendants">
            {kept.map((m) => (
              <View key={m.month} style={styles.keptMonth}>
                <View style={[styles.keptDot, m.kept ? styles.keptYes : styles.keptNo]} />
                {large ? null : (
                  <AppText variant="small" color="inkMuted">
                    {monthInText(m.month, 'MMMMM').toUpperCase()}
                  </AppText>
                )}
              </View>
            ))}
          </View>
        </Card>
      ) : null}

      {hasSavings || hasDebts ? (
        <Card style={styles.card}>
          <View style={styles.header}>
            <View style={styles.flex}>
              <AppText variant="h2" accessibilityRole="header">
                {t('activity.netWorth')}
              </AppText>
              <AppText variant="caption" color="inkMuted">
                {t('activity.netWorthNote')}
              </AppText>
            </View>
            <Money
              cents={netWorth[netWorth.length - 1] ?? 0}
              whole
              color={(netWorth[netWorth.length - 1] ?? 0) < 0 ? 'overInk' : 'ink'}
            />
          </View>
          {few ? null : <BalanceChart balances={netWorth} label={t('activity.netWorthLabel')} />}
        </Card>
      ) : null}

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

      {extra.length > 0 ? (
        <Card style={styles.card}>
          <View style={styles.change}>
            <View style={[styles.changeIcon, styles.mint]}>
              <Banknote
                size={sizes.iconSmall}
                color={colors.evergreen}
                strokeWidth={sizes.iconStroke}
              />
            </View>
            <AppText variant="h2" style={styles.flex} accessibilityRole="header">
              {extra.every((e) => e.count === 3)
                ? t('activity.extraTitle3')
                : t('activity.extraTitle')}
            </AppText>
          </View>
          {extra.map((e) => (
            <View key={e.item.id}>
              <AppText variant="bodyStrong">{e.item.name}</AppText>
              <AppText color="inkMuted">
                {t('activity.extraMonths', { count: e.count, months: monthList(e.months) })}
              </AppText>
            </View>
          ))}
          <AppText variant="caption" color="inkMuted">
            {t('activity.extraTip')}
          </AppText>
        </Card>
      ) : null}

      {few ? null : (
        <CoachChips
          month={limits.current}
          title={t('activity.trendsAskCoach')}
          questions={[t('activity.trendsQuestion1'), t('activity.trendsQuestion2')]}
        />
      )}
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
  change: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  changeIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mint: { backgroundColor: colors.mintWash },
  neutral: { backgroundColor: colors.track },
  keptRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  keptMonth: { alignItems: 'center', gap: space.xs, minWidth: 18 },
  keptDot: { width: 14, height: 14, borderRadius: 7 },
  keptYes: { backgroundColor: colors.evergreen },
  keptNo: { backgroundColor: colors.track, borderWidth: 1, borderColor: colors.border },
});
