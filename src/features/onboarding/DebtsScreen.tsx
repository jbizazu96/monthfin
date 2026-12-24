import { router } from 'expo-router';
import { Lock, X, CreditCard } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  CategoryIcon,
  IconButton,
  Money,
  Screen,
  StepHeader,
} from '@/components';
import { ordinal } from '@/features/bills/logic';
import { DebtFields } from '@/features/debts/DebtFields';
import {
  debtSuggestions,
  debtFormFrom,
  readDebtForm,
  type DebtFormState,
  type DebtSuggestion,
} from '@/features/debts/debtForm';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { useToday } from '@/lib/hooks/useToday';
import { useT } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { colors, radius, sizes, space } from '@/theme';
import { askToSave, useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';

import { OnboardingHero } from './OnboardingHero';
import { newKey, type DebtDraft } from './draft';
import { useOnboarding } from './OnboardingContext';
import { NoneChoice, SuggestionTiles } from './SuggestionTiles';
import { useStepChanged } from './useStepChanged';

/** Mockup 5: What debts are you paying off? (step 2 of 4) */
export function DebtsScreen() {
  const t = useT();
  const { draft, update } = useOnboarding();
  const today = useToday();
  const [debts, setDebts] = useState<DebtDraft[]>(draft.debts);
  const [form, setForm] = useState<DebtFormState | null>(null);
  const [formKey, setFormKey] = useState(0);
  // How the open form started, so just opening it (or tapping a suggestion) isn't a change.
  const [formStart, setFormStart] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Josue's rule: the step needs an answer, a debt or "I have no debts" (no Skip).
  const [noDebts, setNoDebts] = useState(draft.noDebts);
  const [tried, setTried] = useState(false);
  const needAnswer = tried && debts.length === 0 && !noDebts;
  const typedForm = form && JSON.stringify(form) !== formStart ? form : null;

  /** The list with the open form's debt added, or null (reason shown) if it isn't complete. */
  function withForm(): DebtDraft[] | null {
    if (!form) return debts;
    const result = readDebtForm(form);
    if ('error' in result) {
      setError(result.error);
      return null;
    }
    setError(null);
    return [...debts, { ...result.debt, key: newKey('debt') }];
  }

  function addDebt(): boolean {
    const list = withForm();
    if (!list) return false;
    setDebts(list);
    setForm(null);
    return true;
  }

  function closeForm() {
    setForm(null);
    setError(null);
  }

  function openForm(suggestion?: DebtSuggestion) {
    const start = debtFormFrom(suggestion);
    setNoDebts(false);
    setError(null);
    setForm(start);
    setFormStart(JSON.stringify(start));
    setFormKey((k) => k + 1);
  }

  /** Save the debts (and pay-off goals still pointing at one) to the draft. */
  function keep(list: DebtDraft[]) {
    // Drop pay-off goals whose debt was removed here.
    const goals = draft.goals.filter(
      (goal) => !goal.debtKey || list.some((d) => d.key === goal.debtKey),
    );
    update({ debts: list, goals, noDebts: list.length === 0 && noDebts });
  }

  // Going back with debts changed (or a debt typed in the form) asks YES / NO to keep them.
  useUnsavedChanges(
    useStepChanged(
      { debts, form: typedForm, noDebts },
      { debts: draft.debts, form: null, noDebts: draft.noDebts },
    ),
    () => {
      const list = typedForm ? withForm() : debts;
      if (!list) return false;
      keep(list);
      return true;
    },
  );

  // Suggestions not added yet (by name, so "Car loan" disappears once there is one).
  const added = new Set(debts.map((debt) => debt.name.trim().toLowerCase()));
  const suggestions = debtSuggestions().filter((s) => !added.has(s.name.toLowerCase()));

  function next() {
    if (debts.length === 0 && !noDebts) {
      setTried(true);
      return;
    }
    keep(debts);
    router.push('/budget');
  }

  return (
    <Screen
      backdrop={<WashBackdrop color={colors.mintWash} />}
      floatFooter
      footer={
        <>
          {needAnswer ? (
            <AppText color="overInk" align="center" accessibilityLiveRegion="polite">
              {t('onboarding.debts.needAnswer')}
            </AppText>
          ) : null}
          <Button label={t('common.continue')} onPress={next} disabled={form !== null} />
        </>
      }
    >
      <StepHeader step={2} onBack={() => router.back()} />
      <Rise order={0}>
        <OnboardingHero
          icon={CreditCard}
          title={t('onboarding.debts.title')}
          intro={t('onboarding.debts.intro')}
        />
      </Rise>
      <Rise order={1} style={styles.body}>
        {debts.map((debt) => (
          <Card key={debt.key} style={styles.debtRow}>
            <View style={styles.flex}>
              <AppText variant="bodyStrong">{debt.name}</AppText>
              <AppText variant="caption" color="inkMuted">
                {t('onboarding.debts.rowDetail', {
                  amount: formatMoney(debt.minPaymentCents, { whole: true }),
                  day: ordinal(debt.dueDay),
                })}
                {debt.interestRate !== undefined ? ` · ${debt.interestRate}%` : ''}
              </AppText>
            </View>
            <Money cents={debt.balanceCents} whole />
            <IconButton
              accessibilityLabel={t('common.remove', { name: debt.name })}
              onPress={() => setDebts((list) => list.filter((d) => d.key !== debt.key))}
              icon={
                <X size={sizes.iconSmall} color={colors.inkMuted} strokeWidth={sizes.iconStroke} />
              }
            />
          </Card>
        ))}

        {form ? (
          <Card key={formKey} style={styles.form}>
            <DebtFields
              form={form}
              error={error}
              onChange={(next) => {
                setForm(next);
                setError(null);
              }}
              today={today}
            />
            {error ? (
              <AppText variant="caption" color="overInk" accessibilityLiveRegion="polite">
                {error}
              </AppText>
            ) : null}
            <View style={styles.fieldRow}>
              <Button
                variant="dangerSecondary"
                label={t('common.cancel')}
                onPress={() =>
                  typedForm
                    ? askToSave(addDebt, closeForm, { title: t('onboarding.debts.addThis') })
                    : closeForm()
                }
                style={styles.flex}
              />
              <Button label={t('onboarding.debts.addDebt')} onPress={addDebt} style={styles.flex} />
            </View>
          </Card>
        ) : (
          <>
            {suggestions.length > 0 ? (
              <View style={styles.suggestions}>
                <AppText variant="caption" color="inkMuted">
                  {t('onboarding.debts.common')}
                </AppText>
                <SuggestionTiles
                  missing={needAnswer}
                  tiles={suggestions.map((suggestion) => ({
                    key: suggestion.name,
                    label: suggestion.name,
                    accessibilityLabel: t('common.addName', { name: suggestion.name }),
                    icon: <CategoryIcon icon={suggestion.icon} type="debt_payment" />,
                    onPress: () => openForm(suggestion),
                  }))}
                />
              </View>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('onboarding.debts.addAnother')}
              onPress={() => openForm()}
              style={({ pressed }) => [
                styles.dashed,
                needAnswer && styles.dashedMissing,
                pressed && styles.pressed,
              ]}
            >
              <AppText variant="label" color="evergreen">
                {t('onboarding.debts.addAnotherButton')}
              </AppText>
            </Pressable>
            {/* The other answer, until a debt is added. */}
            {debts.length === 0 ? (
              <NoneChoice
                label={t('onboarding.debts.none')}
                checked={noDebts}
                missing={needAnswer}
                onToggle={() => setNoDebts((on) => !on)}
              />
            ) : null}
          </>
        )}

        <Card tone="mint" style={styles.info}>
          <Lock size={14} color={colors.inkMuted} strokeWidth={2} />
          <AppText variant="caption" color="inkMuted" style={styles.flex}>
            {t('onboarding.debts.noBank')}
          </AppText>
        </Card>
      </Rise>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.lg },
  flex: { flex: 1, gap: space.xs + 2 },
  debtRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingRight: space.sm },
  form: { gap: space.md },
  suggestions: { gap: space.sm },
  fieldRow: { flexDirection: 'row', gap: space.md },
  dashed: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.evergreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dashedMissing: { borderColor: colors.overBar, borderWidth: sizes.errorBorder },
  pressed: { backgroundColor: colors.mintWash },
  info: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
});
