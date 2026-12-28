import { useFocusEffect } from 'expo-router';
import {
  ArrowUpDown,
  Banknote,
  Check,
  ChartNoAxesColumn,
  CreditCard,
  PiggyBank,
  Scale,
  Sprout,
  Tags,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Card, Money, OptionField } from '@/components';
import { CoachChips } from '@/features/coach/CoachChips';
import { YearReviewList } from '@/features/report/YearReviewList';
import { BalanceChart } from '@/features/debts/BalanceChart';
import { CountUpMoney } from '@/features/home/CountUpMoney';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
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
import { firstDataMonth, type HistoryLimits } from '@/lib/plans';
import { colors, radius, sizes, space } from '@/theme';
import type { Account, Budget, Category, MonthKey, MonthSummary, RecurringItem } from '@/types';

import { CardTitle } from './CardTitle';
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
 * last 12 months (fewer when the person started later; MonthFin Essential never looks past 12).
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
  const months = trendMonths(limits.current, firstDataMonth(limits));
  const spendingCategories = categories.filter((c) => c.kind === 'expense');
  const [picked, setPicked] = useState<string | null>(null);
  // The green card counts up again each time Activity comes into view.
  const [visits, setVisits] = useState(0);
  useFocusEffect(useCallback(() => setVisits((n) => n + 1), []));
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
      <Rise order={0}>
        <Card tone="green" style={styles.hero}>
          <HeroGradient />
          <AppText variant="caption" color="onGreenMuted">
            {t('activity.trendsHeroLabel')}
          </AppText>
          <View style={styles.heroAmount}>
            <CountUpMoney
              key={visits}
              cents={averageLeft}
              whole
              variant="display"
              color={averageLeft < 0 ? 'overRed' : 'white'}
            />
            <AppText color="onGreenMuted">{t('activity.trendsAMonth')}</AppText>
          </View>
          <AppText variant="caption" color="onGreenMuted">
            {months.length >= 12
              ? t('activity.trendsLast12')
              : t('activity.trendsSince', { month: monthInText(months[0] ?? limits.current) })}
          </AppText>
          <View style={[styles.heroStats, large && styles.heroStatsStacked]}>
            <View style={styles.heroStat}>
              <AppText variant="small" color="onGreenMuted">
                {t('activity.trendsTracked')}
              </AppText>
              <AppText variant="bodyStrong" color="white">
                {months.length}
              </AppText>
            </View>
            {kept.length > 0 ? (
              <View style={styles.heroStat}>
                <AppText variant="small" color="onGreenMuted">
                  {t('activity.keptTitle')}
                </AppText>
                <AppText variant="bodyStrong" color="white">
                  {t('activity.trendsKeptShort', { kept: keptCount, count: kept.length })}
                </AppText>
              </View>
            ) : null}
          </View>
        </Card>
      </Rise>
      {few ? (
        <Card tone="mint" style={styles.fewNote}>
          <View style={styles.fewIcon} importantForAccessibility="no-hide-descendants">
            <Sprout size={sizes.iconSmall} color={colors.ink} strokeWidth={sizes.iconStroke} />
          </View>
          <AppText style={styles.flex}>{t('activity.trendsFew')}</AppText>
        </Card>
      ) : null}

      {changes.length > 0 ? (
        <Rise order={1}>
          <Card style={styles.card}>
            <CardTitle
              icon={ArrowUpDown}
              tint="amber"
              title={t('activity.changesTitle')}
              note={t('activity.changesNote', { month: monthInText(changes[0]!.month, 'MMMM') })}
            />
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
        </Rise>
      ) : null}

      {few ? null : (
        <Rise order={2}>
          <Card style={styles.card}>
            <CardTitle icon={ChartNoAxesColumn} tint="green" title={t('activity.leftByMonth')} />
            <MoneyLeftChart bars={left} />
            <AppText variant="caption" color="inkMuted">
              {t('activity.averageLeft')}{' '}
              <AppText variant="label" color={averageLeft >= 0 ? 'evergreen' : 'overInk'}>
                {t('common.aMonth', { amount: formatMoney(averageLeft, { whole: true }) })}
              </AppText>
            </AppText>
          </Card>
        </Rise>
      )}

      {/* One month is not a trend yet: the note above says when the charts start. */}
      {few ? null : (
        <Rise order={3}>
          <Card style={styles.card}>
            <CardTitle
              icon={Tags}
              tint="blue"
              title={t('activity.trendCategory')}
              right={
                <View style={styles.legend}>
                  <Legend color={colors.evergreen} label={t('activity.plan')} />
                  <Legend color={colors.harvest} label={t('activity.spent')} />
                </View>
              }
            />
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
                  {t('activity.trendAverage', {
                    amount: formatMoney(averageCents, { whole: true }),
                  })}
                </AppText>
              </>
            ) : null}
          </Card>
        </Rise>
      )}

      {kept.length > 0 ? (
        <Rise order={4}>
          <Card style={styles.card}>
            <CardTitle icon={Target} tint="olive" title={t('activity.keptTitle')} />
            <AppText>{t('activity.keptCount', { count: kept.length, kept: keptCount })}</AppText>
            <View style={styles.keptRow} importantForAccessibility="no-hide-descendants">
              {kept.map((m) => (
                <View key={m.month} style={styles.keptMonth}>
                  <View style={[styles.keptDot, m.kept ? styles.keptYes : styles.keptNo]}>
                    {m.kept ? <Check size={12} color={colors.white} strokeWidth={3} /> : null}
                  </View>
                  {large ? null : (
                    <AppText variant="small" color="inkMuted">
                      {monthInText(m.month, 'MMMMM').toUpperCase()}
                    </AppText>
                  )}
                </View>
              ))}
            </View>
          </Card>
        </Rise>
      ) : null}

      {hasSavings || hasDebts ? (
        <Rise order={5}>
          <Card style={styles.card}>
            <CardTitle
              icon={Scale}
              tint="purple"
              title={t('activity.netWorth')}
              note={t('activity.netWorthNote')}
              right={
                <Money
                  cents={netWorth[netWorth.length - 1] ?? 0}
                  whole
                  color={(netWorth[netWorth.length - 1] ?? 0) < 0 ? 'overInk' : 'ink'}
                />
              }
            />
            {few ? null : <BalanceChart balances={netWorth} label={t('activity.netWorthLabel')} />}
          </Card>
        </Rise>
      ) : null}

      <Rise order={6}>
        <Card style={styles.card}>
          <CardTitle
            icon={PiggyBank}
            tint="teal"
            title={t('activity.trendSavings')}
            right={hasSavings ? <Money cents={savings[savings.length - 1] ?? 0} whole /> : null}
          />
          {!hasSavings ? (
            <AppText color="inkMuted">{t('activity.trendNoSavings')}</AppText>
          ) : few ? null : (
            <BalanceChart balances={savings} label={t('activity.trendSavingsLabel')} />
          )}
        </Card>
      </Rise>

      <Rise order={7}>
        <Card style={styles.card}>
          <CardTitle
            icon={CreditCard}
            tint="clay"
            title={t('activity.totalDebt')}
            right={hasDebts ? <Money cents={debts[debts.length - 1] ?? 0} whole /> : null}
          />
          {!hasDebts ? (
            <AppText color="inkMuted">{t('activity.trendNoDebts')}</AppText>
          ) : few ? null : (
            <BalanceChart balances={debts} label={t('activity.totalByMonth')} />
          )}
        </Card>
      </Rise>

      {extra.length > 0 ? (
        <Rise order={8}>
          <Card style={styles.card}>
            <CardTitle
              icon={Banknote}
              tint="green"
              title={
                extra.every((e) => e.count === 3)
                  ? t('activity.extraTitle3')
                  : t('activity.extraTitle')
              }
            />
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
        </Rise>
      ) : null}

      <YearReviewList months={summaries} />

      {few ? null : (
        <CoachChips
          month={limits.current}
          title={t('activity.trendsAskCoach')}
          questions={[
            t('activity.trendsQuestion1'),
            t('activity.trendsQuestion2'),
            t('activity.trendsQuestion3'),
            t('activity.trendsQuestion4'),
            t('activity.trendsQuestion5'),
            t('activity.trendsQuestion6'),
            t('activity.trendsQuestion7'),
          ]}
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
  hero: { gap: space.sm },
  heroAmount: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm, flexWrap: 'wrap' },
  heroStats: {
    flexDirection: 'row',
    gap: space.xxl,
    borderTopWidth: 1,
    borderTopColor: colors.evergreen700,
    paddingTop: space.md,
    marginTop: space.xs,
  },
  heroStatsStacked: { flexDirection: 'column', gap: space.md },
  heroStat: { gap: 2 },
  fewNote: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  fewIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.harvest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: { gap: space.md },
  flex: { flex: 1 },
  legend: { flexDirection: 'row', gap: space.md },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  dot: { width: 10, height: 10, borderRadius: 3 },
  change: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  changeIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mint: { backgroundColor: colors.mintWash },
  neutral: { backgroundColor: colors.track },
  keptRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  keptMonth: { alignItems: 'center', gap: space.xs, minWidth: 18 },
  keptDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keptYes: { backgroundColor: colors.evergreen },
  keptNo: { backgroundColor: colors.track, borderWidth: 1, borderColor: colors.border },
});
