import { addDays } from 'date-fns';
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
import { t as text, useT, type TextKey } from '@/lib/i18n';
import { firstPaydayToAsk, formatDate, nextPayday, parseDateKey, toDateKey } from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';

import { newKey, type IncomeDraft, type IncomeFrequency } from './draft';
import { useOnboarding } from './OnboardingContext';
import { expectedMonthlyIncome, lastPaidWindowDays } from './plan';
import { useStepChanged } from './useStepChanged';

const FREQUENCIES: { value: IncomeFrequency; label: TextKey }[] = [
  { value: 'weekly', label: 'onboarding.income.weekly' },
  { value: 'biweekly', label: 'onboarding.income.biweekly' },
  { value: 'monthly', label: 'onboarding.income.monthly' },
];

/** "Next one: Fri, Jan 2" under the date, so people can check the guess. */
function nextPaydayText(income: IncomeDraft, today: string): string {
  let next = nextPayday(income.lastPaid, income.frequency);
  while (next < today) next = nextPayday(next, income.frequency);
  return text('onboarding.income.nextExpected', {
    date: formatDate(parseDateKey(next), text('dates.dayShort')),
  });
}

/** Mockup 4: How does money come in? (step 1 of 4) */
export function IncomeScreen() {
  const t = useT();
  const session = useHousehold();
  const { draft, update } = useOnboarding();
  const today = toDateKey(new Date());
  const [incomes, setIncomes] = useState<IncomeDraft[]>(() => {
    // One paycheck card for you, one for your partner (couple),
    // then any "other income". Answers already given are kept, even after going back and
    // changing the pick on the first screen.
    const audience = draft.audience ?? session?.household.audience ?? 'solo';
    const partnerName = (draft.people?.partnerName ?? session?.household.partnerName ?? '').trim();
    const hasPartner = audience !== 'solo';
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
    const me = { ...existing('me'), who: session?.profile.name || t('onboarding.income.you') };
    const partner = hasPartner
      ? [{ ...existing('partner'), who: partnerName || t('onboarding.income.partner') }]
      : [];
    const others = draft.incomes.filter((income) => !income.fixedName);
    return [me, ...partner, ...others];
  });
  const [error, setError] = useState(false);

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
      setError(true);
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
              {t('onboarding.income.needOne')}
            </AppText>
          ) : null}
          <Button label={t('common.continue')} onPress={next} />
        </>
      }
    >
      <StepHeader step={1} onBack={() => router.back()} />
      <View style={styles.intro}>
        <AppText variant="h1" accessibilityRole="header">
          {t('onboarding.income.title')}
        </AppText>
        <AppText color="inkMuted">{t('onboarding.income.intro')}</AppText>
      </View>

      {incomes.map((income) => (
        <Card key={income.key} style={styles.card}>
          <View style={styles.cardTop}>
            {income.fixedName ? (
              <AppText variant="bodyStrong" style={styles.who}>
                {t('onboarding.income.estimated', { who: income.who })}
              </AppText>
            ) : (
              <View style={styles.who}>
                <TextField
                  label={t('onboarding.income.whatIsIt')}
                  hideLabel
                  placeholder={t('onboarding.income.otherExample')}
                  value={income.who}
                  maxLength={40}
                  onChangeText={(who) => change(income.key, { who })}
                />
              </View>
            )}
            <MoneyInput
              cents={income.amountCents}
              placeholder={income.fixedName ? 200000 : 50000}
              onChange={(amountCents) => {
                change(income.key, { amountCents });
                setError(false);
              }}
              // "Add at least one paycheck amount": every empty amount is outlined.
              error={error && !income.amountCents}
              accessibilityLabel={t('onboarding.income.amountLabel', {
                who: income.who || t('categories.defaults.otherIncome'),
              })}
            />
            {income.fixedName ? null : (
              <IconButton
                accessibilityLabel={t('onboarding.income.removeIncome')}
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
          <View
            style={styles.pills}
            accessibilityRole="radiogroup"
            accessibilityLabel={t('onboarding.income.howOften')}
          >
            {FREQUENCIES.map((option) => (
              <Chip
                key={option.value}
                label={t(option.label)}
                selected={income.frequency === option.value}
                onPress={() => changeFrequency(income, option.value)}
              />
            ))}
          </View>
          <DayPicker
            label={t('onboarding.income.lastPaid')}
            value={income.lastPaid}
            onChange={(lastPaid) => change(income.key, { lastPaid })}
            today={today}
            days={lastPaidWindowDays(income.frequency)}
            direction="back"
          />
          <AppText variant="caption" color="inkMuted">
            {nextPaydayText(income, today)}
            {firstPaydayToAsk(income.lastPaid, income.frequency, today) === income.lastPaid
              ? ` ${t('onboarding.income.askLast')}`
              : ''}
          </AppText>
        </Card>
      ))}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('onboarding.income.addOther')}
        onPress={addOther}
        style={({ pressed }) => [styles.dashed, pressed && styles.pressed]}
      >
        <AppText variant="label" color="evergreen">
          {t('onboarding.income.addOtherButton')}
        </AppText>
      </Pressable>

      <View style={styles.total}>
        <AppText color="inkMuted">{t('onboarding.income.perMonth')}</AppText>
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
