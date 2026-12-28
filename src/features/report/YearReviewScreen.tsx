import { router, useLocalSearchParams } from 'expo-router';
import {
  CalendarCheck,
  CalendarHeart,
  Feather,
  PiggyBank,
  Sparkles,
  TrendingDown,
  Trophy,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  Chip,
  EmptyState,
  LoadingScreen,
  Money,
  NavHeader,
  Screen,
} from '@/components';
import { spendingSlices } from '@/features/activity/logic';
import { MoneyLeftChart } from '@/features/activity/MoneyLeftChart';
import { DonutCard, SpendingDonut } from '@/features/activity/SpendingDonut';
import { CoachChips } from '@/features/coach/CoachChips';
import { CountUpMoney } from '@/features/home/CountUpMoney';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { ProSheet, useProAccess } from '@/features/pro';
import { useWins } from '@/features/wins/useWins';
import { WinTile } from '@/features/wins/WinTile';
import { useAllCategories, useBudgets, useCheckins, useMonths } from '@/lib/firebase';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { useToday } from '@/lib/hooks/useToday';
import { formatDate, formatMoney, formatMonth, parseMonthKey } from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { hasProFeature, SUBSCRIPTIONS_LIVE } from '@/lib/plans';
import { useHousehold } from '@/lib/session';
import { categoryColors, colors, radius, sizes, space } from '@/theme';

import { incomeUse, reviewYears, yearQuestions, yearReview, type YearMonth } from './year';
import { useT } from '@/lib/i18n';

/**
 * MonthFin Pro: a year in numbers, from the Home card in late December and January, Profile →
 * Budget and Activity → Trends (any year with entries, picked with the year chips on top).
 */
export function YearReviewScreen() {
  const t = useT();
  const params = useLocalSearchParams<{ year?: string }>();
  const today = useToday();
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const months = useMonths(hid);
  const categories = useAllCategories(hid);
  const budgets = useBudgets(hid);
  const checkins = useCheckins(hid);
  const wins = useWins(hid, session?.user.uid ?? '');
  const access = useProAccess();
  const large = useLargeText();
  const [upgrade, setUpgrade] = useState(false);
  if (!session) return null;
  if (!months || !categories || !budgets || !checkins || !wins || !access) return <LoadingScreen />;

  // Every year with entries (Profile, Trends): without a year, the last finished one.
  const years = reviewYears(months, today);
  const year = /^\d{4}$/.test(params.year ?? '')
    ? Number(params.year)
    : ((years.find((y) => !y.current) ?? years[0])?.year ?? Number(today.slice(0, 4)));
  const picker =
    years.length > 1 ? (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.years}
      >
        {years.map((y) => (
          <Chip
            key={y.year}
            label={String(y.year)}
            selected={y.year === year}
            accessibilityLabel={t('year.pickYear', { year: y.year })}
            onPress={() => router.setParams({ year: String(y.year) })}
          />
        ))}
      </ScrollView>
    ) : null;

  const header = (
    <NavHeader
      title={t('year.title', { year })}
      left={{ label: t('common.back'), onPress: () => goBack() }}
    />
  );

  if (!hasProFeature(access, SUBSCRIPTIONS_LIVE)) {
    return (
      <Screen>
        {header}
        <Card>
          <EmptyState
            icon={
              <CalendarHeart
                size={sizes.icon}
                color={colors.evergreen}
                strokeWidth={sizes.iconStroke}
              />
            }
            title={t('year.inReview')}
            body={t('year.withPro')}
          />
          <Button label={t('pro.seePro')} onPress={() => setUpgrade(true)} />
        </Card>
        <ProSheet
          visible={upgrade}
          reason={{ kind: 'upgrade' }}
          onClose={() => setUpgrade(false)}
        />
      </Screen>
    );
  }

  const review = yearReview({
    year,
    months,
    categories,
    budgets,
    checkins,
    earned: wins.earned,
    record: wins.record,
  });

  if (review.monthsLogged === 0) {
    return (
      <Screen>
        {header}
        <Card>
          <EmptyState
            icon={
              <CalendarHeart
                size={sizes.icon}
                color={colors.evergreen}
                strokeWidth={sizes.iconStroke}
              />
            }
            title={t('year.nothing', { year })}
            body={t('year.nothingBody')}
          />
        </Card>
        {picker}
      </Screen>
    );
  }

  const topCategory =
    categories
      .filter((c) => c.kind === 'expense' && (review.byCategory[c.id] ?? 0) > 0)
      .sort((a, b) => (review.byCategory[b.id] ?? 0) - (review.byCategory[a.id] ?? 0))[0]?.name ??
    null;
  const partNames = {
    expenses: t('year.partExpenses'),
    debt: t('year.partDebt'),
    saved: t('year.partSaved'),
    left: t('year.partLeft'),
  };
  const useSlices = spendingSlices(
    incomeUse(review).map((part) => ({
      id: part.id,
      name: partNames[part.id],
      cents: part.cents,
      color: PART_COLORS[part.id],
    })),
    t('activity.otherCategories'),
  );
  const highlights: HighlightProps[] = [];
  if (review.bestMonth) {
    highlights.push({
      icon: Trophy,
      tint: categoryColors.amber,
      label: t('year.best'),
      value: formatMonth(review.bestMonth.month, 'MMMM'),
      sub: t('year.bestSub', { amount: formatMoney(review.bestMonth.leftCents, { whole: true }) }),
    });
  }
  if (review.lightestMonth) {
    highlights.push({
      icon: Feather,
      tint: categoryColors.teal,
      label: t('year.lightest'),
      value: formatMonth(review.lightestMonth.month, 'MMMM'),
      sub: t('year.lightestSub', {
        amount: formatMoney(review.lightestMonth.spentCents, { whole: true }),
      }),
    });
  }
  if (review.savedCents > 0) {
    highlights.push({
      icon: PiggyBank,
      tint: categoryColors.green,
      label: t('year.savedTile'),
      value: formatMoney(review.savedCents, { whole: true }),
      sub: t('year.savedSub'),
    });
  }
  if (review.debtPaidCents > 0) {
    highlights.push({
      icon: TrendingDown,
      tint: categoryColors.blue,
      label: t('year.debtTile'),
      value: formatMoney(review.debtPaidCents, { whole: true }),
      sub: t('year.debtSub'),
    });
  }
  if (review.checkins > 0) {
    highlights.push({
      icon: CalendarCheck,
      tint: categoryColors.purple,
      label: t('year.checkinTile'),
      value: String(review.checkins),
      sub: t('year.checkinSub', { count: review.checkins }),
    });
  }
  let order = 0;

  return (
    <Screen>
      {header}
      {picker}

      <Rise order={order++}>
        <Card tone="green" style={styles.hero}>
          <HeroGradient />
          <View style={styles.heroTop}>
            <AppText variant="caption" color="onGreenMuted">
              {t('year.inReview')}
            </AppText>
            <AppText variant="display" color="white" accessibilityRole="header">
              {String(year)}
            </AppText>
            <AppText color="onGreenMuted">
              {t('year.logged', { count: review.monthsLogged })}
            </AppText>
          </View>
          <View style={styles.heroLine} />
          <View style={styles.heroLeft}>
            <AppText variant="caption" color="onGreenMuted">
              {t('year.leftOver')}
            </AppText>
            <CountUpMoney
              cents={review.leftCents}
              whole
              variant="h1"
              color={review.leftCents >= 0 ? 'white' : 'overRed'}
            />
            {/* Saved plus left over, as a share of income; below zero says by how much instead. */}
            {review.leftCents < 0 ? (
              <AppText variant="caption" color="overRed">
                {t('year.keptOver', {
                  amount: formatMoney(-review.leftCents, { whole: true }),
                })}
              </AppText>
            ) : review.keptShare !== null ? (
              <AppText variant="caption" color="onGreenMuted">
                {t('year.kept', { percent: Math.round(review.keptShare * 100) })}
              </AppText>
            ) : null}
          </View>
          <View style={[styles.stats, large && styles.stack]}>
            <Stat label={t('report.moneyIn')} cents={review.incomeCents} />
            <Stat label={t('report.spent')} cents={review.spentCents} />
          </View>
        </Card>
      </Rise>

      <Rise order={order++}>
        <Card style={styles.card}>
          <View>
            <AppText variant="h2" accessibilityRole="header">
              {t('year.monthByMonth')}
            </AppText>
            <AppText variant="caption" color="inkMuted">
              {t('year.monthByMonthBody')}
            </AppText>
          </View>
          <MoneyLeftChart
            bars={review.months.map((m) => ({ month: m.month, cents: m.leftCents }))}
          />
        </Card>
      </Rise>

      {highlights.length > 0 ? (
        <Rise order={order++}>
          <View style={styles.section}>
            <AppText variant="h2" accessibilityRole="header">
              {t('year.highlights')}
            </AppText>
            <View style={styles.tiles}>
              {highlights.map((h) => (
                <Highlight key={h.label} {...h} />
              ))}
            </View>
          </View>
        </Rise>
      ) : null}

      {review.monthsPlanned > 0 ? (
        <Rise order={order++}>
          <Card style={styles.card}>
            <AppText variant="h2" accessibilityRole="header">
              {t('year.planTitle')}
            </AppText>
            <PlanDots months={review.months} />
            <AppText color="inkMuted">
              {t('year.within', { within: review.monthsWithinPlan, count: review.monthsPlanned })}
            </AppText>
          </Card>
        </Rise>
      ) : null}

      <Rise order={order++}>
        <SpendingDonut
          categories={categories}
          byCategory={review.byCategory}
          title={t('year.where')}
        />
      </Rise>

      {useSlices.length > 1 ? (
        <Rise order={order++}>
          <DonutCard
            title={t('year.incomeUsed')}
            center={review.leftCents >= 0 ? t('year.incomeCenter') : t('year.outCenter')}
            slices={useSlices}
          />
        </Rise>
      ) : null}

      {review.wins.length > 0 ? (
        <Rise order={order++}>
          <View style={styles.section}>
            <AppText variant="h2" accessibilityRole="header">
              {t('year.wins')}
            </AppText>
            <Card style={styles.grid}>
              {review.wins.map((win) => (
                <WinTile key={win.id} win={win} />
              ))}
            </Card>
          </View>
        </Rise>
      ) : null}

      <Rise order={order++}>
        <CoachChips
          month={`${year}-12`}
          title={t('year.askCoach')}
          questions={yearQuestions(year, topCategory)}
        />
      </Rise>

      <Rise order={order++}>
        <Card tone="amber" style={styles.closing}>
          <View style={styles.closingIcon}>
            <Sparkles size={sizes.icon} color={colors.amberInk} strokeWidth={sizes.iconStroke} />
          </View>
          <AppText variant="h2" align="center" accessibilityRole="header">
            {t('year.closingTitle', { next: year + 1 })}
          </AppText>
          <AppText color="inkMuted" align="center">
            {t('year.closingBody')}
          </AppText>
        </Card>
      </Rise>
    </Screen>
  );
}

/** The colors of "How your income was used". */
const PART_COLORS = {
  expenses: 'amber',
  debt: 'blue',
  saved: 'teal',
  left: 'green',
} as const;

interface HighlightProps {
  icon: LucideIcon;
  tint: { bg: string; fg: string };
  label: string;
  value: string;
  sub: string;
}

/** A highlight tile: round icon, what it is, the number or month, and a few words. */
function Highlight({ icon: Icon, tint, label, value, sub }: HighlightProps) {
  const large = useLargeText();
  return (
    <View
      style={[styles.tile, large && styles.tileWide]}
      accessible
      accessibilityLabel={`${label}: ${value}, ${sub}`}
    >
      <Card style={styles.tileCard}>
        <View style={[styles.tileIcon, { backgroundColor: tint.bg }]}>
          <Icon size={sizes.iconSmall} color={tint.fg} strokeWidth={sizes.iconStroke} />
        </View>
        <AppText variant="caption" color="inkMuted">
          {label}
        </AppText>
        <AppText variant="h2">{value}</AppText>
        <AppText variant="caption" color="inkMuted">
          {sub}
        </AppText>
      </Card>
    </View>
  );
}

/** Twelve dots, January first: green within plan, red over, grey without a plan; a legend under. */
function PlanDots({ months }: { months: YearMonth[] }) {
  const t = useT();
  const large = useLargeText();
  const state = (m: YearMonth) =>
    m.withinPlan === null
      ? t('year.planNone')
      : m.withinPlan
        ? t('year.planWithin')
        : t('year.planOver');
  return (
    <View style={styles.dotsWrap}>
      <View
        style={styles.dots}
        accessible
        accessibilityLabel={months
          .filter((m) => m.logged)
          .map((m) => t('year.planMonth', { month: formatMonth(m.month, 'MMMM'), state: state(m) }))
          .join('. ')}
      >
        {months.map((m) => (
          <View key={m.month} style={styles.dotColumn}>
            <View
              style={[
                styles.dot,
                m.withinPlan === true && styles.dotWithin,
                m.withinPlan === false && styles.dotOver,
                !m.logged && styles.dotEmpty,
              ]}
            />
            {large ? null : (
              <AppText variant="small" color="inkMuted">
                {formatDate(parseMonthKey(m.month), 'MMMMM').toUpperCase()}
              </AppText>
            )}
          </View>
        ))}
      </View>
      <View style={styles.legend} importantForAccessibility="no-hide-descendants">
        <Legend style={styles.dotWithin} label={t('year.planWithin')} />
        <Legend style={styles.dotOver} label={t('year.planOver')} />
        <Legend label={t('year.planNone')} />
      </View>
    </View>
  );
}

function Legend({ style, label }: { style?: object; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, style]} />
      <AppText variant="caption" color="inkMuted">
        {label}
      </AppText>
    </View>
  );
}

function Stat({ label, cents }: { label: string; cents: number }) {
  return (
    <View style={styles.stat}>
      <AppText variant="caption" color="onGreenMuted">
        {label}
      </AppText>
      {/* Below zero on green uses overRed (Design system). */}
      <Money cents={cents} whole color={cents < 0 ? 'overRed' : 'white'} variant="h2" />
    </View>
  );
}

const styles = StyleSheet.create({
  years: { gap: space.sm, paddingVertical: space.xs },
  hero: { gap: space.md },
  heroTop: { gap: 2 },
  heroLine: { height: 1, backgroundColor: colors.evergreen700 },
  heroLeft: { gap: 2 },
  stats: { flexDirection: 'row', gap: space.md },
  stack: { flexDirection: 'column', alignItems: 'flex-start' },
  stat: { flex: 1, gap: 2 },
  card: { gap: space.md },
  section: { gap: space.sm },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: { flexGrow: 1, flexBasis: '45%' },
  tileCard: { flexGrow: 1, gap: 4 },
  tileWide: { flexBasis: '100%' },
  tileIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.xs,
  },
  dotsWrap: { gap: space.md },
  dots: { flexDirection: 'row', justifyContent: 'space-between' },
  dotColumn: { alignItems: 'center', gap: space.xs, flex: 1 },
  dot: { width: 16, height: 16, borderRadius: 8, backgroundColor: colors.track },
  dotWithin: { backgroundColor: colors.evergreen },
  dotOver: { backgroundColor: colors.overBar },
  dotEmpty: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  legendDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.track },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  closing: { alignItems: 'center', gap: space.sm, paddingVertical: space.xl },
  closingIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
