import { router } from 'expo-router';
import { CreditCard, Lock, Pencil, Trash2 } from 'lucide-react-native';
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
  DEFAULT_DEBT_EXAMPLES,
  debtSuggestions,
  debtFormFrom,
  readDebtForm,
  type DebtFormState,
  type DebtSuggestion,
} from '@/features/debts/debtForm';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { confirmDanger } from '@/lib/dialog';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { useToday } from '@/lib/hooks/useToday';
import { t as text, useT } from '@/lib/i18n';
import { decimalMark, formatMoney } from '@/lib/money';
import { colors, radius, sizes, space } from '@/theme';
import { askToSave, useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';

import { OnboardingHero } from './OnboardingHero';
import { newKey, type DebtDraft } from './draft';
import { useOnboarding } from './OnboardingContext';
import { NoneChoice, SuggestionTiles } from './SuggestionTiles';
import { useStepChanged } from './useStepChanged';

/** The form filled in from a debt already in the list, to change it. */
function formFromDraft(debt: DebtDraft): DebtFormState {
  return {
    examples: DEFAULT_DEBT_EXAMPLES,
    name: debt.name,
    type: debt.type,
    balanceCents: debt.balanceCents,
    minPaymentCents: debt.minPaymentCents || null,
    rate:
      debt.interestRate !== undefined ? String(debt.interestRate).replace('.', decimalMark()) : '',
    nextDue: debt.nextDue,
  };
}

/** Mockup 5: What debts are you paying off? (step 2 of 4) */
export function DebtsScreen() {
  const t = useT();
  const { draft, update } = useOnboarding();
  const today = useToday();
  const large = useLargeText();
  const [debts, setDebts] = useState<DebtDraft[]>(draft.debts);
  const [form, setForm] = useState<DebtFormState | null>(null);
  // The debt being changed (its key), or null while adding a new one.
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  // How the open form started, so just opening it (or tapping a suggestion) isn't a change.
  const [formStart, setFormStart] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Josue's rule: the step needs an answer, a debt or "I have no debts" (no Skip).
  const [noDebts, setNoDebts] = useState(draft.noDebts);
  const [tried, setTried] = useState(false);
  const needAnswer = tried && debts.length === 0 && !noDebts;
  const typedForm = form && JSON.stringify(form) !== formStart ? form : null;

  /**
   * The list with the open form's debt in it (added, or in place of the one being changed, which
   * keeps its key so a pay-off goal stays with it), or null (reason shown) if it isn't complete.
   * Every box is required here (Josue's rule).
   */
  function withForm(): DebtDraft[] | null {
    if (!form) return debts;
    const result = readDebtForm(form, { requireAll: true });
    if ('error' in result) {
      setError(result.error);
      return null;
    }
    setError(null);
    if (editingKey) {
      return debts.map((d) => (d.key === editingKey ? { ...result.debt, key: editingKey } : d));
    }
    return [...debts, { ...result.debt, key: newKey('debt') }];
  }

  function addDebt(): boolean {
    const list = withForm();
    if (!list) return false;
    setDebts(list);
    setForm(null);
    setEditingKey(null);
    return true;
  }

  function removeDebt(debt: DebtDraft) {
    confirmDanger({
      title: text('onboarding.debts.removeTitle', { name: debt.name }),
      message: text('onboarding.debts.removeBody'),
      confirmLabel: text('onboarding.debts.removeConfirm'),
      onConfirm: () => {
        setDebts((list) => list.filter((d) => d.key !== debt.key));
        if (editingKey === debt.key) closeForm();
      },
    });
  }

  function closeForm() {
    setForm(null);
    setEditingKey(null);
    setError(null);
  }

  function openForm(suggestion?: DebtSuggestion) {
    start(debtFormFrom(suggestion), null);
  }

  function openEdit(debt: DebtDraft) {
    if (form) return; // finish the open form first
    start(formFromDraft(debt), debt.key);
  }

  function start(start: DebtFormState, key: string | null) {
    setEditingKey(key);
    setNoDebts(false);
    setError(null);
    setForm(start);
    setFormStart(JSON.stringify(start));
    setFormKey((k) => k + 1);
  }

  /** Save the debts (and pay-off goals still pointing at one) to the draft. */
  function keep(list: DebtDraft[]) {
    // Drop pay-off goals whose debt was removed here; a changed debt carries its balance (and,
    // when the goal still has its own "Pay off …" name, the new name) into its goal.
    const goals = draft.goals.flatMap((goal) => {
      if (!goal.debtKey) return [goal];
      const debt = list.find((d) => d.key === goal.debtKey);
      if (!debt) return [];
      const before = draft.debts.find((d) => d.key === goal.debtKey);
      const ownName =
        before && goal.name === text('onboarding.goals.payOff', { name: before.name });
      return [
        {
          ...goal,
          targetCents: debt.balanceCents,
          name: ownName ? text('onboarding.goals.payOff', { name: debt.name }) : goal.name,
        },
      ];
    });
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
        {debts
          .filter((debt) => debt.key !== editingKey)
          .map((debt) => (
            <Card key={debt.key} style={styles.debtRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('onboarding.debts.edit', { name: debt.name })}
                onPress={() => openEdit(debt)}
                style={styles.rowPress}
              >
                <View style={styles.flex}>
                  <AppText variant="bodyStrong">{debt.name}</AppText>
                  <AppText variant="caption" color="inkMuted">
                    {t('onboarding.debts.rowDetail', {
                      amount: formatMoney(debt.minPaymentCents, { whole: true }),
                      day: ordinal(debt.dueDay),
                    })}
                    {debt.interestRate !== undefined
                      ? ` · ${String(debt.interestRate).replace('.', decimalMark())}%`
                      : ''}
                  </AppText>
                  {large ? <Money cents={debt.balanceCents} whole /> : null}
                </View>
                {large ? null : <Money cents={debt.balanceCents} whole />}
              </Pressable>
              <IconButton
                accessibilityLabel={t('onboarding.debts.edit', { name: debt.name })}
                onPress={() => openEdit(debt)}
                icon={
                  <Pencil
                    size={sizes.iconSmall}
                    color={colors.evergreen}
                    strokeWidth={sizes.iconStroke}
                  />
                }
              />
              <IconButton
                accessibilityLabel={t('common.remove', { name: debt.name })}
                onPress={() => removeDebt(debt)}
                icon={
                  <Trash2
                    size={sizes.iconSmall}
                    color={colors.overInk}
                    strokeWidth={sizes.iconStroke}
                  />
                }
              />
            </Card>
          ))}

        {form ? (
          <Card key={formKey} style={styles.form}>
            <DebtFields
              rateRequired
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
                    ? askToSave(addDebt, closeForm, {
                        title: t(
                          editingKey ? 'onboarding.debts.saveThis' : 'onboarding.debts.addThis',
                        ),
                      })
                    : closeForm()
                }
                style={styles.flex}
              />
              <Button
                label={t(editingKey ? 'onboarding.debts.saveDebt' : 'onboarding.debts.addDebt')}
                onPress={addDebt}
                style={styles.flex}
              />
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
  rowPress: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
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
