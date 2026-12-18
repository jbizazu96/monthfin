import { addDays, format } from 'date-fns';
import { router } from 'expo-router';
import { X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  Chip,
  DayPicker,
  IconButton,
  Money,
  MoneyInput,
  Screen,
  StepHeader,
  TextField,
} from '@/components';
import { firstPaydayToAsk, nextPayday, parseDateKey, toDateKey } from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';

import { newKey, type IncomeDraft, type IncomeFrequency } from './draft';
import { useOnboarding } from './OnboardingContext';
import { expectedMonthlyIncome, lastPaidWindowDays } from './plan';
import { useStepChanged } from './useStepChanged';

const FREQUENCIES: { value: IncomeFrequency; label: string }[] = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'biweekly', label: 'Biweekly' },
  { value: 'monthly', label: 'Monthly' },
];

/** "Next one: Fri, Jan 2" under the date, so people can check the guess. */
function nextPaydayText(income: IncomeDraft, today: string): string {
  let next = nextPayday(income.lastPaid, income.frequency);
  while (next < today) next = nextPayday(next, income.frequency);
  return `Next one expected ${format(parseDateKey(next), 'EEE, MMM d')}.`;
}

/** Mockup 4: How does money come in? (step 1 of 4) */
export function IncomeScreen() {
  const session = useHousehold();
  const { draft, update } = useOnboarding();
  const today = toDateKey(new Date());
  const [incomes, setIncomes] = useState<IncomeDraft[]>(() => {
    // One paycheck card for you, one for your partner (couple, or family with a partner),
    // then any "other income". Answers already given are kept, even after going back and
    // changing the pick on the first screen.
    const audience = draft.audience ?? session?.household.audience ?? 'solo';
    const partnerName = (draft.people?.partnerName ?? session?.household.partnerName ?? '').trim();
    const hasPartner = audience === 'couple' || (audience === 'family' && partnerName !== '');
    const card = (role: 'me' | 'partner'): IncomeDraft => ({
      key: newKey('income'),
      who: '',
      fixedName: true,
      role,
      amountCents: null,
      frequency: 'biweekly',
      lastPaid: today,
    });
    const existing = (role: 'me' | 'partner') =>
      draft.incomes.find((income) => income.role === role) ?? card(role);
    const me = { ...existing('me'), who: session?.profile.name || 'You' };
    const partner = hasPartner ? [{ ...existing('partner'), who: partnerName || 'Partner' }] : [];
    const others = draft.incomes.filter((income) => !income.fixedName);
    return [me, ...partner, ...others];
  });
  const [error, setError] = useState<string | null>(null);

  // A shorter pay period can't start further back than one period: reset the date to today.
  const changeFrequency = (income: IncomeDraft, frequency: IncomeFrequency) => {
    const oldest = toDateKey(addDays(parseDateKey(today), 1 - lastPaidWindowDays(frequency)));
    change(income.key, { frequency, lastPaid: income.lastPaid < oldest ? today : income.lastPaid });
  };

  const change = (key: string, changes: Partial<IncomeDraft>) =>
    setIncomes((list) =>
      list.map((income) => (income.key === key ? { ...income, ...changes } : income)),
    );

  function addOther() {
    setIncomes((list) => [
      ...list,
      {
        key: newKey('income'),
        who: '',
        fixedName: false,
        amountCents: null,
        frequency: 'monthly',
        lastPaid: today,
      },
    ]);
  }

  // Going back with paychecks changed but not saved asks YES / NO to keep them.
  useUnsavedChanges(useStepChanged(incomes, draft.incomes), () => {
    update({ incomes });
    return true;
  });

  function next() {
    const filled = incomes.filter((income) => income.amountCents && income.amountCents > 0);
    if (filled.length === 0) {
      setError('Add at least one paycheck amount. A rough number is fine.');
      return;
    }
    update({ incomes });
    router.push('/debts');
  }

  if (!session) return null;
  const monthly = expectedMonthlyIncome(incomes);

  return (
    <Screen
      footer={
        <>
          {/* Shown next to the button, so it's seen even when the list is scrolled. */}
          {error ? (
            <AppText color="overInk" align="center" accessibilityLiveRegion="polite">
              {error}
            </AppText>
          ) : null}
          <Button label="Continue" onPress={next} />
        </>
      }
    >
      <StepHeader step={1} onBack={() => router.back()} />
      <View style={styles.intro}>
        <AppText variant="h1" accessibilityRole="header">
          How does money come in?
        </AppText>
        <AppText color="inkMuted">
          Pay can change, so a rough guess is fine. On each payday we’ll ask how much came in and
          record the real amount.
        </AppText>
      </View>

      {incomes.map((income) => (
        <Card key={income.key} style={styles.card}>
          <View style={styles.cardTop}>
            {income.fixedName ? (
              <AppText variant="bodyStrong" style={styles.who}>
                {income.who} · estimated pay
              </AppText>
            ) : (
              <View style={styles.who}>
                <TextField
                  label="What is it?"
                  hideLabel
                  placeholder="Side job, rent, support"
                  value={income.who}
                  maxLength={40}
                  onChangeText={(who) => change(income.key, { who })}
                />
              </View>
            )}
            <MoneyInput
              cents={income.amountCents}
              placeholder={income.fixedName ? '$2,000' : '$500'}
              onChange={(amountCents) => {
                change(income.key, { amountCents });
                setError(null);
              }}
              // "Add at least one paycheck amount": every empty amount is outlined.
              error={!!error && !income.amountCents}
              accessibilityLabel={`${income.who || 'Other income'} estimated pay per paycheck`}
            />
            {income.fixedName ? null : (
              <IconButton
                accessibilityLabel="Remove this income"
                onPress={() => setIncomes((list) => list.filter((i) => i.key !== income.key))}
                icon={
                  <X
                    size={sizes.iconSmall}
                    color={colors.inkMuted}
                    strokeWidth={sizes.iconStroke}
                  />
                }
              />
            )}
          </View>
          <View style={styles.pills} accessibilityRole="radiogroup" accessibilityLabel="How often">
            {FREQUENCIES.map((option) => (
              <Chip
                key={option.value}
                label={option.label}
                selected={income.frequency === option.value}
                onPress={() => changeFrequency(income, option.value)}
              />
            ))}
          </View>
          <DayPicker
            label="When was the last paycheck?"
            value={income.lastPaid}
            onChange={(lastPaid) => change(income.key, { lastPaid })}
            today={today}
            days={lastPaidWindowDays(income.frequency)}
            direction="back"
          />
          <AppText variant="caption" color="inkMuted">
            {nextPaydayText(income, today)}
            {firstPaydayToAsk(income.lastPaid, income.frequency, today) === income.lastPaid
              ? ' We’ll ask for the exact amount of the last one too, so this month starts right.'
              : ''}
          </AppText>
        </Card>
      ))}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add other income, like a side job, rent or support"
        onPress={addOther}
        style={({ pressed }) => [styles.dashed, pressed && styles.pressed]}
      >
        <AppText variant="label" color="evergreen">
          + Add other income (side job, rent, support)
        </AppText>
      </Pressable>

      <View style={styles.total}>
        <AppText color="inkMuted">About per month</AppText>
        <Money cents={monthly} whole color="evergreen" style={styles.totalMoney} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.sm },
  card: { gap: space.md },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  who: { flex: 1 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  dashed: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.evergreen,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.md,
  },
  pressed: { backgroundColor: colors.mintWash },
  total: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totalMoney: { fontSize: 24 },
});
