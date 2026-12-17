import { router } from 'expo-router';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Chip,
  IconButton,
  MoneyInput,
  NavHeader,
  Screen,
  SegmentedControl,
  TextField,
} from '@/components';
import { SAVINGS_SUGGESTIONS } from '@/features/onboarding/goals';
import {
  createGoal,
  reportWriteError,
  useAccounts,
  useBalanceEntries,
  useGoals,
} from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import {
  addMonthsToKey,
  debtBalance,
  formatMoney,
  formatMonth,
  goalPace,
  isDebtAccount,
  monthsBetween,
  toMonthKey,
} from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import type { Cents, GoalType } from '@/types';

/** "By when" goes up to 10 years out. */
const MAX_MONTHS = 120;

const TYPES: { value: GoalType; label: string }[] = [
  { value: 'save', label: 'Save up' },
  { value: 'pay_off', label: 'Pay off a debt' },
];

/**
 * New goal (from Goals, or "Set your next goal"): save up for something, or pay off a debt.
 * A savings goal gets its own savings account and a planned monthly amount.
 */
export function NewGoalScreen() {
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const goals = useGoals(hid) ?? [];
  const accounts = useAccounts(hid) ?? [];
  const entries = useBalanceEntries(hid) ?? [];
  const today = useToday();
  const currentMonth = toMonthKey(new Date());

  const [type, setType] = useState<GoalType>('save');
  const [name, setName] = useState('');
  const [example, setExample] = useState('$5,000');
  const [target, setTarget] = useState<Cents | null>(null);
  const [month, setMonth] = useState(addMonthsToKey(currentMonth, 12));
  const [debtId, setDebtId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [startMonth] = useState(month);

  const taken = new Set(goals.map((g) => g.name.trim().toLowerCase()));
  const ideas = SAVINGS_SUGGESTIONS.filter((s) => !taken.has(s.name.toLowerCase()));
  const payingOff = new Set(goals.filter((g) => g.type === 'pay_off').map((g) => g.accountId));
  const debts = accounts
    .filter(isDebtAccount)
    .map((a) => ({ account: a, balance: Math.max(0, debtBalance(a, entries)) }))
    .filter((d) => d.balance > 0 && !payingOff.has(d.account.id));
  const debt = debts.find((d) => d.account.id === debtId);
  const months = monthsBetween(currentMonth, month);
  const amount = type === 'save' ? (target ?? 0) : (debt?.balance ?? 0);
  const pace = type === 'save' && amount > 0 ? goalPace(amount, 0, months) : 0;

  /** Show what's missing; always false. */
  function fail(message: string): false {
    setError(message);
    return false;
  }

  /** Save the goal (no navigation). False, with the reason shown, if something's missing. */
  function write(): boolean {
    if (type === 'save' && !name.trim()) return fail('Give your goal a name.');
    if (type === 'pay_off' && !debt) return fail('Pick a debt.');
    if (amount <= 0) return fail('How much is the goal?');
    createGoal(
      hid,
      {
        name: type === 'save' ? name : `Pay off ${debt?.account.name ?? ''}`,
        type,
        targetCents: amount,
        targetDate: month,
        accountId: type === 'pay_off' ? debt?.account.id : undefined,
        monthlyCents: type === 'save' ? pace : undefined,
      },
      today,
    ).catch(reportWriteError('createGoal'));
    return true;
  }

  const dirty =
    type !== 'save' ||
    name.trim() !== '' ||
    target !== null ||
    debtId !== null ||
    month !== startMonth;
  const allowLeaving = useUnsavedChanges(dirty, write);

  function save() {
    if (!write()) return;
    allowLeaving();
    router.back();
  }

  if (!session) return null;

  return (
    <Screen
      footer={
        <>
          {error ? (
            <AppText color="amberInk" align="center" accessibilityLiveRegion="polite">
              {error}
            </AppText>
          ) : null}
          <Button label="Save goal" onPress={save} />
        </>
      }
    >
      <NavHeader title="New goal" left={{ label: 'Cancel', onPress: () => router.back() }} />
      <SegmentedControl
        options={TYPES}
        value={type}
        onChange={(value) => {
          setType(value);
          setError(null);
        }}
        accessibilityLabel="Goal type"
      />

      {type === 'save' ? (
        <>
          <TextField
            label="Name"
            placeholder="e.g. Emergency fund"
            value={name}
            maxLength={60}
            onChangeText={(text) => {
              setName(text);
              setError(null);
            }}
          />
          {ideas.length > 0 ? (
            <View style={styles.chips}>
              {ideas.map((idea) => (
                <Chip
                  key={idea.id}
                  label={idea.name}
                  selected={name === idea.name}
                  onPress={() => {
                    setName(idea.name);
                    setExample(idea.example);
                    setMonth(addMonthsToKey(currentMonth, idea.months));
                    setError(null);
                  }}
                />
              ))}
            </View>
          ) : null}
          <View style={styles.field}>
            <AppText variant="label" color="inkMuted">
              How much?
            </AppText>
            <MoneyInput
              size="field"
              placeholder={`e.g. ${example}`}
              cents={target}
              onChange={(cents) => {
                setTarget(cents);
                setError(null);
              }}
              accessibilityLabel="Goal amount"
            />
          </View>
        </>
      ) : debts.length === 0 ? (
        <AppText color="inkMuted">
          No debts to pay off. Debts with a balance show here once they’re added.
        </AppText>
      ) : (
        <View style={styles.field} accessibilityRole="radiogroup">
          <AppText variant="label" color="inkMuted">
            Which debt?
          </AppText>
          {debts.map((d) => (
            <Chip
              key={d.account.id}
              shape="tile"
              label={d.account.name}
              subtitle={`${formatMoney(d.balance, { whole: true })} left`}
              selected={d.account.id === debtId}
              onPress={() => {
                setDebtId(d.account.id);
                setError(null);
              }}
            />
          ))}
        </View>
      )}

      <View style={styles.field}>
        <AppText variant="label" color="inkMuted">
          By when?
        </AppText>
        <View style={styles.monthBox}>
          <IconButton
            accessibilityLabel="One month earlier"
            onPress={() => months > 1 && setMonth(addMonthsToKey(month, -1))}
            icon={
              <ChevronLeft
                size={sizes.iconSmall}
                color={colors.ink}
                strokeWidth={sizes.iconStroke}
              />
            }
          />
          <AppText style={styles.flex} align="center" accessibilityLiveRegion="polite">
            {formatMonth(month, 'MMM yyyy')}
          </AppText>
          <IconButton
            accessibilityLabel="One month later"
            onPress={() => months < MAX_MONTHS && setMonth(addMonthsToKey(month, 1))}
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
      {pace > 0 ? (
        <AppText variant="caption" color="evergreen">
          That’s {formatMoney(pace, { whole: true })} a month.
        </AppText>
      ) : type === 'pay_off' && debt ? (
        <AppText variant="caption" color="inkMuted">
          Your monthly payment goes toward this. We’ll show if it gets you there by then.
        </AppText>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  field: { gap: space.sm },
  flex: { flex: 1 },
  monthBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: space.xs,
  },
});
