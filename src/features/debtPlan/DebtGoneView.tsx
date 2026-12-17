import { router } from 'expo-router';
import { Check, RefreshCw } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, LoadingScreen, Money, Screen } from '@/components';
import { formatMoney, formatMonth } from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import type { Account, Cents } from '@/types';

import { DebtSegments } from './DebtSegments';
import { debtGone, downToGo } from './logic';
import { useDebtPlanData } from './useDebtPlanData';

/**
 * Debt payoff plan, "A debt is gone" (B3): shown instead of "Payment saved" when a payment
 * brings a debt to $0. Debts left, the debt-free date, and where its monthly payment goes now.
 */
export function DebtGoneView({ account, beforeCents }: { account: Account; beforeCents: Cents }) {
  const session = useHousehold();
  const data = useDebtPlanData(session?.household.id ?? '');
  if (!session) return null;
  if (!data) return <LoadingScreen tone="linen" />;

  const gone = debtGone({
    account,
    accounts: data.accounts,
    entries: data.entries,
    recurring: data.recurring,
    plan: data.plan,
    currentMonth: data.currentMonth,
  });
  const paid = gone.total - gone.left;
  const badge = gone.left === 0 ? 'Debt-free' : paid === 1 ? 'First debt paid off' : null;
  const whole = (c: Cents) => formatMoney(c, { whole: true });
  const freed = gone.freedCents;

  function seeNext() {
    router.replace(data?.plan ? '/debt-plan' : '/debt-plan/compare');
  }

  return (
    <Screen
      footer={
        <>
          {gone.left > 0 ? (
            <Button
              variant="celebration"
              label={data.plan ? 'See what’s next' : 'Make a payoff plan'}
              onPress={seeNext}
            />
          ) : null}
          <Button
            label="Done"
            variant={gone.left > 0 ? 'text' : 'celebration'}
            onPress={() => router.back()}
          />
        </>
      }
    >
      <View style={styles.top}>
        <View style={styles.icon} importantForAccessibility="no-hide-descendants">
          <Check size={sizes.icon + 6} color={colors.harvest} strokeWidth={3} />
        </View>
        {badge ? (
          <View style={styles.badge}>
            <AppText variant="label" color="amberInk">
              New badge · {badge}
            </AppText>
          </View>
        ) : null}
        <AppText variant="h1" accessibilityRole="header">
          {account.name} is paid off. {downToGo(paid, gone.left)}
        </AppText>
      </View>

      <Card style={styles.card}>
        <View
          style={styles.row}
          accessible
          accessibilityLabel={`${account.name}: was ${whole(beforeCents)}, now $0`}
        >
          <AppText color="inkMuted" style={styles.flex}>
            {account.name}
          </AppText>
          <Money cents={beforeCents} whole color="inkMuted" style={styles.struck} />
          <Money cents={0} whole />
        </View>
        <View style={styles.row}>
          <AppText color="inkMuted" style={styles.flex}>
            Debts left
          </AppText>
          <AppText variant="bodyStrong">
            {gone.left} of {gone.total}
          </AppText>
        </View>
        <DebtSegments segments={gone.segments} label={`${paid} of ${gone.total} debts paid off`} />
        {gone.debtFreeMonth ? (
          <AppText variant="caption" color="inkMuted">
            {data.plan ? 'With your plan you’re' : 'At this pace you’re'} debt-free in{' '}
            {formatMonth(gone.debtFreeMonth, 'MMMM yyyy')}.
          </AppText>
        ) : null}
      </Card>

      {gone.left > 0 && freed > 0 ? (
        <Card tone="mint" style={styles.note}>
          <RefreshCw size={18} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
          {gone.next ? (
            <AppText style={styles.flex}>
              The <AppText variant="bodyStrong">{whole(freed)}</AppText> you paid {account.name} now
              rolls into {gone.next.name}:{' '}
              <AppText variant="bodyStrong">{whole(gone.next.monthlyCents)} a month</AppText>. Next
              win in {formatMonth(gone.next.winMonth, 'MMM yyyy')}.
            </AppText>
          ) : (
            <AppText style={styles.flex}>
              The <AppText variant="bodyStrong">{whole(freed)}</AppText> a month you paid{' '}
              {account.name} is free now. A payoff plan rolls it into your next debt.
            </AppText>
          )}
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { gap: space.lg, marginTop: space.xxl, alignItems: 'flex-start' },
  icon: {
    width: 64,
    height: 64,
    borderRadius: radius.xl,
    backgroundColor: colors.evergreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    backgroundColor: colors.amberWash,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  card: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  struck: { textDecorationLine: 'line-through' },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.lg },
});
