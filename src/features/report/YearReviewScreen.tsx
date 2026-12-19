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

/** MonthFin Pro: a year in numbers, from the Home card in late December and January. */
export function YearReviewScreen() {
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
    <NavHeader title={`Your ${year}`} left={{ label: 'Back', onPress: () => goBack() }} />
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
            title="Your year in review"
            body="Your year in numbers comes with MonthFin Pro."
          />
          <Button label="See MonthFin Pro" onPress={() => setUpgrade(true)} />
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
            title={`Nothing logged in ${year}`}
            body="Once you log a few months, your year in numbers shows up here."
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
          {year} in review
        </AppText>
        <AppText color="onGreenMuted">
          {review.monthsLogged === 1
            ? 'You logged 1 month. Every entry counts.'
            : `You logged ${review.monthsLogged} months. That’s a real habit.`}
        </AppText>
        <View style={[styles.stats, large && styles.stack]}>
          <Stat label="Money in" cents={review.incomeCents} />
          <Stat label="Spent" cents={review.spentCents} />
        </View>
        <View style={[styles.stats, large && styles.stack]}>
          <Stat label="Saved" cents={review.savedCents} />
          <Stat label="Money left" cents={review.leftCents} />
        </View>
      </Card>

      {review.bestMonth ? (
        <Card style={styles.card}>
          <AppText variant="h2" accessibilityRole="header">
            Best month
          </AppText>
          <AppText>
            {formatMonth(review.bestMonth.month)}:{' '}
            <AppText
              variant="bodyStrong"
              color={review.bestMonth.leftCents >= 0 ? 'evergreen' : 'overInk'}
            >
              {formatMoney(review.bestMonth.leftCents, { whole: true })} left
            </AppText>
          </AppText>
        </Card>
      ) : null}

      {review.topCategories.length > 0 ? (
        <Card style={styles.card}>
          <AppText variant="h2" accessibilityRole="header">
            Where the money went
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
            Your habits
          </AppText>
          {review.debtPaidCents > 0 ? (
            <AppText>
              You paid{' '}
              <AppText variant="bodyStrong">
                {formatMoney(review.debtPaidCents, { whole: true })}
              </AppText>{' '}
              toward debt.
            </AppText>
          ) : null}
          {review.monthsPlanned > 0 ? (
            <AppText>
              Every planned category stayed within plan in{' '}
              <AppText variant="bodyStrong">
                {review.monthsWithinPlan} of {review.monthsPlanned}
              </AppText>{' '}
              {review.monthsPlanned === 1 ? 'month' : 'months'}.
            </AppText>
          ) : null}
          {review.checkins > 0 ? (
            <AppText>
              You did{' '}
              <AppText variant="bodyStrong">
                {review.checkins} monthly {review.checkins === 1 ? 'check-in' : 'check-ins'}
              </AppText>
              .
            </AppText>
          ) : null}
        </Card>
      ) : null}

      {review.wins.length > 0 ? (
        <>
          <AppText variant="h2" accessibilityRole="header">
            Wins this year
          </AppText>
          <Card style={styles.grid}>
            {review.wins.map((win) => (
              <WinTile key={win.id} win={win} />
            ))}
          </Card>
        </>
      ) : null}

      <AppText color="inkMuted" style={styles.closing}>
        Here’s to {year + 1}. Keep logging, and next year’s review will be even fuller.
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
