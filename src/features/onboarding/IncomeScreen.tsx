import { addDays } from 'date-fns';
import { router } from 'expo-router';
import { X, Wallet } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  DateField,
  IconButton,
  Money,
  MoneyInput,
  OptionField,
  Screen,
  StepHeader,
  TextField,
} from '@/components';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { t as text, useT, type TextKey } from '@/lib/i18n';
import { formatDate, nextPayday, parseDateKey, toDateKey } from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';

import { OnboardingHero } from './OnboardingHero';
import { newKey, type IncomeDraft, type IncomeFrequency } from './draft';
import { useOnboarding } from './OnboardingContext';
import {
  expectedMonthlyIncome,
  incomeMissing,
  incomeProblem,
  incomeStarted,
  lastPaidWindowDays,
} from './plan';
import { useStepChanged } from './useStepChanged';

const FREQUENCIES: { value: IncomeFrequency; label: TextKey }[] = [
  { value: 'weekly', label: 'onboarding.income.weekly' },
  { value: 'biweekly', label: 'onboarding.income.biweekly' },
  { value: 'monthly', label: 'onboarding.income.monthly' },
];

/** "Next one: Fri, Jan 2" under the date, so people can check the guess. */
function nextPaydayText(lastPaid: string, frequency: IncomeFrequency, today: string): string {
  let next = nextPayday(lastPaid, frequency);
  while (next < today) next = nextPayday(next, frequency);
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
      frequency: null,
      lastPaid: null,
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
  // Set by Continue: from then on the missing boxes are outlined red as long as they're empty.
  const [tried, setTried] = useState(false);
  const problem = tried ? incomeProblem(incomes) : null;

  /** The earliest last payday: one pay period back (a shorter period can't start further back). */
  const oldestLastPaid = (frequency: IncomeFrequency | null) =>
    toDateKey(addDays(parseDateKey(today), 1 - lastPaidWindowDays(frequency)));

  // A last payday too far back for the new period is cleared, to be picked again.
  const changeFrequency = (income: IncomeDraft, frequency: IncomeFrequency) => {
    const tooOld = income.lastPaid !== null && income.lastPaid < oldestLastPaid(frequency);
    change(income.key, { frequency, ...(tooOld ? { lastPaid: null } : {}) });
  };

  /** Should this box be outlined red? */
  const missing = (income: IncomeDraft, field: 'name' | 'amount' | 'frequency' | 'lastPaid') =>
    problem === 'none'
      ? // Nothing filled in anywhere: outline the first card's boxes.
        income.key === incomes[0]?.key && incomeMissing(income).includes(field)
      : problem === 'incomplete' && incomeStarted(income) && incomeMissing(income).includes(field);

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
        frequency: null,
        lastPaid: null,
      },
    ]);
  }

  // Going back with paychecks changed but not saved asks YES / NO to keep them.
  useUnsavedChanges(useStepChanged(incomes, draft.incomes), () => {
    update({ incomes });
    return true;
  });

  function next() {
    if (incomeProblem(incomes)) {
      setTried(true);
      return;
    }
    update({ incomes });
    router.push('/debts');
  }

  if (!session) return null;
  const monthly = expectedMonthlyIncome(incomes);

  return (
    <Screen
      backdrop={<WashBackdrop color={colors.mintWash} />}
      floatFooter
      footer={
        <>
          {/* Shown next to the button, so it's seen even when the list is scrolled. */}
          {problem ? (
            <AppText color="overInk" align="center" accessibilityLiveRegion="polite">
              {t(problem === 'none' ? 'onboarding.income.needOne' : 'onboarding.income.fillIn')}
            </AppText>
          ) : null}
          <Button label={t('common.continue')} onPress={next} />
        </>
      }
    >
      <StepHeader step={1} onBack={() => router.back()} />
      <Rise order={0}>
        <OnboardingHero
          icon={Wallet}
          title={t('onboarding.income.title')}
          intro={t('onboarding.income.intro')}
        />
      </Rise>
      <Rise order={1} style={styles.body}>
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
                    error={missing(income, 'name')}
                    maxLength={40}
                    onChangeText={(who) => change(income.key, { who })}
                  />
                </View>
              )}
              <MoneyInput
                cents={income.amountCents}
                placeholder={income.fixedName ? 200000 : 50000}
                onChange={(amountCents) => change(income.key, { amountCents })}
                error={missing(income, 'amount')}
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
            {/* Both start empty and open a list or a calendar (Josue's rule: nothing pre-picked). */}
            <OptionField<IncomeFrequency>
              label={t('onboarding.income.howOften')}
              value={income.frequency}
              placeholder={t('onboarding.income.pickOften')}
              options={FREQUENCIES.map((option) => ({
                value: option.value,
                label: t(option.label),
              }))}
              onChange={(frequency) => changeFrequency(income, frequency)}
              error={missing(income, 'frequency')}
            />
            <DateField
              label={t('onboarding.income.lastPaid')}
              value={income.lastPaid}
              placeholder={t('onboarding.income.pickLastPaid')}
              min={oldestLastPaid(income.frequency)}
              max={today}
              onChange={(lastPaid) => change(income.key, { lastPaid })}
              error={missing(income, 'lastPaid')}
            />
            {income.lastPaid && income.frequency ? (
              <AppText variant="caption" color="inkMuted">
                {`${nextPaydayText(income.lastPaid, income.frequency, today)} ${t('onboarding.income.askLast')}`}
              </AppText>
            ) : null}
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
      </Rise>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.lg },
  card: { gap: space.md },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  who: { flex: 1 },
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
