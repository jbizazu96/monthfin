import { router } from 'expo-router';
import {
  ChevronLeft,
  ChevronRight,
  Plane,
  Plus,
  Shield,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  Chip,
  IconButton,
  MoneyInput,
  Screen,
  StepHeader,
  TextField,
} from '@/components';
import { addMonthsToKey, formatMonth, formatMoney, monthsBetween, toMonthKey } from '@/lib/money';
import { colors, radius, sizes, space } from '@/theme';

import type { GoalDraft, GoalKind } from './draft';
import { useOnboarding } from './OnboardingContext';
import { goalMonthly } from './plan';

const KINDS: { kind: GoalKind; label: string; Icon: LucideIcon; defaultName: string }[] = [
  { kind: 'emergency', label: 'Emergency fund', Icon: Shield, defaultName: 'Emergency fund' },
  { kind: 'pay_off', label: 'Pay off a debt', Icon: TrendingUp, defaultName: 'Pay off a debt' },
  { kind: 'vacation', label: 'Vacation or trip', Icon: Plane, defaultName: 'Vacation' },
  { kind: 'other', label: 'Something else', Icon: Plus, defaultName: '' },
];

/** Mockup 7: Set your first goal (step 4 of 4). */
export function GoalScreen() {
  const { draft, update } = useOnboarding();
  const currentMonth = toMonthKey(new Date());
  const [goal, setGoal] = useState<GoalDraft>(
    () =>
      draft.goal ?? {
        kind: 'emergency',
        name: 'Emergency fund',
        targetCents: null,
        targetMonth: addMonthsToKey(currentMonth, 12),
      },
  );
  const [error, setError] = useState<string | null>(null);

  function choose(kind: GoalKind) {
    const option = KINDS.find((k) => k.kind === kind);
    if (kind === 'pay_off') {
      const debt = draft.debts[0];
      setGoal({
        ...goal,
        kind,
        debtKey: debt?.key,
        name: debt ? `Pay off ${debt.name}` : 'Pay off a debt',
        targetCents: debt?.balanceCents ?? null,
      });
    } else {
      setGoal({ ...goal, kind, debtKey: undefined, name: option?.defaultName ?? '' });
    }
    setError(null);
  }

  function next() {
    if (goal.kind === 'pay_off' && !goal.debtKey)
      return setError('Add a debt in step 2 first, or pick another goal.');
    if (!goal.name.trim()) return setError('Give your goal a name.');
    if (!goal.targetCents) return setError('Add how much you want to reach.');
    update({ goal });
    router.push('/reminders');
  }

  function skip() {
    update({ goal: null });
    router.push('/reminders');
  }

  const months = monthsBetween(currentMonth, goal.targetMonth);
  const pace = goalMonthly(goal, currentMonth);
  const isPayOff = goal.kind === 'pay_off';

  return (
    <Screen
      footer={
        <>
          {/* Shown next to the button, so it's seen even when the screen is scrolled. */}
          {error ? (
            <AppText color="amberInk" align="center" accessibilityLiveRegion="polite">
              {error}
            </AppText>
          ) : null}
          <Button label="Continue" onPress={next} />
          <Button variant="text" label="Skip for now" onPress={skip} />
        </>
      }
    >
      <StepHeader step={4} onBack={() => router.back()} />
      <AppText variant="h1" accessibilityRole="header">
        Set your first goal
      </AppText>

      <View style={styles.grid} accessibilityRole="radiogroup">
        {KINDS.map(({ kind, label, Icon }) => (
          <View key={kind} style={styles.cell}>
            <Chip
              shape="tile"
              label={label}
              selected={goal.kind === kind}
              onPress={() => choose(kind)}
              icon={
                <Icon
                  size={sizes.iconSmall}
                  color={colors.evergreen}
                  strokeWidth={sizes.iconStroke}
                />
              }
            />
          </View>
        ))}
      </View>

      {goal.kind === 'other' ? (
        <TextField
          label="What are you saving for?"
          placeholder="New car, school, a wedding"
          value={goal.name}
          maxLength={40}
          onChangeText={(name) => setGoal({ ...goal, name })}
        />
      ) : null}

      {isPayOff ? (
        draft.debts.length === 0 ? (
          <Card tone="amber">
            <AppText variant="caption">Add a debt in step 2 first, or pick another goal.</AppText>
          </Card>
        ) : (
          <View style={styles.pills} accessibilityRole="radiogroup" accessibilityLabel="Which debt">
            {draft.debts.map((debt) => (
              <Chip
                key={debt.key}
                label={debt.name}
                selected={goal.debtKey === debt.key}
                onPress={() =>
                  setGoal({
                    ...goal,
                    debtKey: debt.key,
                    name: `Pay off ${debt.name}`,
                    targetCents: debt.balanceCents,
                  })
                }
              />
            ))}
          </View>
        )
      ) : null}

      <View style={styles.row}>
        {isPayOff ? null : (
          <View style={styles.flex}>
            <AppText variant="label" color="inkMuted">
              How much?
            </AppText>
            <MoneyInput
              key={goal.kind}
              size="field"
              placeholder="$5,000"
              cents={goal.targetCents}
              onChange={(targetCents) => setGoal({ ...goal, targetCents })}
              accessibilityLabel="Goal amount"
            />
          </View>
        )}
        <View style={styles.flex}>
          <AppText variant="label" color="inkMuted">
            By when?
          </AppText>
          <View style={styles.monthBox}>
            <IconButton
              accessibilityLabel="One month earlier"
              onPress={() =>
                months > 1 &&
                setGoal({ ...goal, targetMonth: addMonthsToKey(goal.targetMonth, -1) })
              }
              icon={
                <ChevronLeft
                  size={sizes.iconSmall}
                  color={colors.ink}
                  strokeWidth={sizes.iconStroke}
                />
              }
            />
            <AppText style={styles.month} align="center" accessibilityLiveRegion="polite">
              {formatMonth(goal.targetMonth)}
            </AppText>
            <IconButton
              accessibilityLabel="One month later"
              onPress={() =>
                months < 120 &&
                setGoal({ ...goal, targetMonth: addMonthsToKey(goal.targetMonth, 1) })
              }
              icon={
                <ChevronRight
                  size={sizes.iconSmall}
                  color={colors.ink}
                  strokeWidth={sizes.iconStroke}
                />
              }
            />
          </View>
        </View>
      </View>

      {pace > 0 ? (
        <Card tone="mint" style={styles.info}>
          <TrendingUp
            size={sizes.iconSmall}
            color={colors.evergreen}
            strokeWidth={sizes.iconStroke}
          />
          <AppText variant="caption" style={styles.flex}>
            That’s <AppText variant="label">{formatMoney(pace, { whole: true })} a month</AppText>.
            We’ll add it to your plan.
          </AppText>
        </Card>
      ) : null}
      {isPayOff && goal.targetCents ? (
        <Card tone="mint" style={styles.info}>
          <TrendingUp
            size={sizes.iconSmall}
            color={colors.evergreen}
            strokeWidth={sizes.iconStroke}
          />
          <AppText variant="caption" style={styles.flex}>
            Your monthly payment already goes toward this. We’ll show your progress every month.
          </AppText>
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  cell: { width: '48%', flexGrow: 1 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  row: { flexDirection: 'row', gap: space.md },
  flex: { flex: 1, gap: space.xs + 2 },
  monthBox: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  month: { flex: 1 },
  info: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
});
