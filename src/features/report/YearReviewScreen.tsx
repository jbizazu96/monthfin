import { useLocalSearchParams } from 'expo-router';
import { CalendarHeart } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  EmptyState,
  LoadingScreen,
  Money,
  NavHeader,
  ProgressBar,
  Screen,
} from '@/components';
import { ProSheet, useProAccess } from '@/features/pro';
import { useWins } from '@/features/wins/useWins';
import { WinTile } from '@/features/wins/WinTile';
import { useAllCategories, useBudgets, useCheckins, useMonths } from '@/lib/firebase';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { useToday } from '@/lib/hooks/useToday';
import { formatMoney, formatMonth } from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { hasProFeature, SUBSCRIPTIONS_LIVE } from '@/lib/plans';
import { useHousehold } from '@/lib/session';
import { colors, sizes, space } from '@/theme';

import { yearReview } from './year';
import { useT } from '@/lib/i18n';

/** MonthFin Pro: a year in numbers, from the Home card in late December and January. */
export function YearReviewScreen() {
  const t = useT();
  const params = useLocalSearchParams<{ year?: string }>();
  const today = useToday();
  const year = /^\d{4}$/.test(params.year ?? '') ? Number(params.year) : Number(today.slice(0, 4));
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
      </Screen>
    );
  }

  return (
    <Screen>
      {header}

      <Card tone="green" style={styles.hero}>
        <AppText variant="h1" color="white" accessibilityRole="header">
          {t('year.heading', { year })}
        </AppText>
        <AppText color="onGreenMuted">{t('year.logged', { count: review.monthsLogged })}</AppText>
        <View style={[styles.stats, large && styles.stack]}>
          <Stat label={t('report.moneyIn')} cents={review.incomeCents} />
          <Stat label={t('report.spent')} cents={review.spentCents} />
        </View>
        <View style={[styles.stats, large && styles.stack]}>
          <Stat label={t('report.savedLabel')} cents={review.savedCents} />
          <Stat label={t('report.moneyLeft')} cents={review.leftCents} />
        </View>
      </Card>

      {review.bestMonth ? (
        <Card style={styles.card}>
          <AppText variant="h2" accessibilityRole="header">
            {t('year.best')}
          </AppText>
          <AppText
            variant="bodyStrong"
            color={review.bestMonth.leftCents >= 0 ? 'evergreen' : 'overInk'}
          >
            {t('year.bestLine', {
              month: formatMonth(review.bestMonth.month),
              amount: formatMoney(review.bestMonth.leftCents, { whole: true }),
            })}
          </AppText>
        </Card>
      ) : null}

      {review.topCategories.length > 0 ? (
        <Card style={styles.card}>
          <AppText variant="h2" accessibilityRole="header">
            {t('year.where')}
          </AppText>
          {review.topCategories.map((c) => (
            <View key={c.name} style={styles.line}>
              <View style={[styles.lineTop, large && styles.stack]}>
                <AppText variant="bodyStrong" style={large ? undefined : styles.flex}>
                  {c.name}
                </AppText>
                <AppText variant="bodyStrong">
                  {formatMoney(c.amountCents, { whole: true })}
                </AppText>
                <AppText variant="caption" color="inkMuted">
                  {Math.round(c.share * 100)}%
                </AppText>
              </View>
              <ProgressBar value={c.share} tone="harvest" />
            </View>
          ))}
        </Card>
      ) : null}

      {review.debtPaidCents > 0 || review.monthsPlanned > 0 || review.checkins > 0 ? (
        <Card style={styles.card}>
          <AppText variant="h2" accessibilityRole="header">
            {t('year.habits')}
          </AppText>
          {review.debtPaidCents > 0 ? (
            <AppText>
              {t('year.debtPaid', { amount: formatMoney(review.debtPaidCents, { whole: true }) })}
            </AppText>
          ) : null}
          {review.monthsPlanned > 0 ? (
            <AppText>
              {t('year.within', { within: review.monthsWithinPlan, count: review.monthsPlanned })}
            </AppText>
          ) : null}
          {review.checkins > 0 ? (
            <AppText>{t('year.checkins', { count: review.checkins })}</AppText>
          ) : null}
        </Card>
      ) : null}

      {review.wins.length > 0 ? (
        <>
          <AppText variant="h2" accessibilityRole="header">
            {t('year.wins')}
          </AppText>
          <Card style={styles.grid}>
            {review.wins.map((win) => (
              <WinTile key={win.id} win={win} />
            ))}
          </Card>
        </>
      ) : null}

      <AppText color="inkMuted" style={styles.closing}>
        {t('year.closing', { next: year + 1 })}
      </AppText>
    </Screen>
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
  hero: { gap: space.md },
  stats: { flexDirection: 'row', gap: space.md },
  stack: { flexDirection: 'column', alignItems: 'flex-start' },
  stat: { flex: 1, gap: 2 },
  card: { gap: space.sm },
  line: { gap: space.xs, paddingVertical: space.xs },
  lineTop: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  flex: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  closing: { textAlign: 'center', paddingVertical: space.md },
});
