import { router } from 'expo-router';
import { ArrowUp, Target } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Card, EmptyState, Money, NavHeader, ProgressBar, Screen } from '@/components';
import { useAccounts, useBalanceEntries, useGoals, useRecurring } from '@/lib/firebase';
import { formatMoney, toMonthKey } from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import type { Goal } from '@/types';

import { goalStatus, totalSaved, type GoalStatus } from './logic';

/**
 * Mockup 21: Goals. Each goal with how far along it is and whether it's on track. Tap a savings
 * goal to put money in; tap a pay-off goal to see its debt. "New" adds a goal.
 */
export function GoalsScreen() {
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const goals = useGoals(hid);
  const accounts = useAccounts(hid);
  const entries = useBalanceEntries(hid);
  const recurring = useRecurring(hid);

  if (!session) return null;
  const currentMonth = toMonthKey(new Date());
  const rows = (goals ?? []).map((goal) => ({
    goal,
    status: goalStatus(goal, accounts ?? [], entries ?? [], recurring ?? [], currentMonth),
  }));
  const saved = totalSaved(rows);

  return (
    <Screen>
      <NavHeader
        title="Goals"
        left={{ label: 'Back', onPress: () => router.back() }}
        right={{ label: 'New', onPress: () => router.push('/goals/new') }}
      />
      {goals && rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={
              <Target size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
            }
            title="No goals yet"
            body="Saving for something, or paying off a debt? Add a goal and we’ll keep track."
            actionLabel="Add a goal"
            onAction={() => router.push('/goals/new')}
          />
        </Card>
      ) : null}
      {rows.map(({ goal, status }) => (
        <GoalCard key={goal.id} goal={goal} status={status} />
      ))}
      {rows.some((r) => r.goal.type === 'save') ? (
        <Card tone="mint" style={styles.total}>
          <ArrowUp size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
          <AppText style={styles.flex}>
            Total saved across goals:{' '}
            <AppText variant="bodyStrong">{formatMoney(saved, { whole: true })}</AppText>
          </AppText>
        </Card>
      ) : null}
    </Screen>
  );
}

function GoalCard({ goal, status }: { goal: Goal; status: GoalStatus }) {
  const payOff = goal.type === 'pay_off';
  const behind = !status.onTrack;
  function open() {
    if (payOff) {
      if (goal.accountId) router.push({ pathname: '/debts/[id]', params: { id: goal.accountId } });
    } else {
      router.push({ pathname: '/goals/[id]/deposit', params: { id: goal.id } });
    }
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${goal.name}. ${formatMoney(status.doneCents, { whole: true })} of ${formatMoney(status.targetCents, { whole: true })}. ${status.line}`}
      accessibilityHint={payOff ? 'Shows this debt' : 'Put money toward this goal'}
      onPress={open}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.row}>
        <AppText variant="bodyStrong" style={styles.flex} numberOfLines={1}>
          {goal.name}
        </AppText>
        <AppText variant="caption" color="inkMuted">
          {status.kindLabel}
        </AppText>
      </View>
      <View style={styles.amounts}>
        <Money cents={status.doneCents} whole variant="h1" style={styles.flex} />
        <AppText color="inkMuted">
          of {formatMoney(status.targetCents, { whole: true })}
          {payOff ? ' paid' : ''}
        </AppText>
      </View>
      <ProgressBar value={status.share} tone={behind ? 'harvest' : 'evergreen'} />
      <AppText variant="label" color={behind ? 'amberInk' : 'evergreen'}>
        {status.line}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: space.lg,
    gap: space.sm,
  },
  pressed: { backgroundColor: colors.mintWash },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  amounts: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  flex: { flex: 1 },
  total: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.lg },
});
