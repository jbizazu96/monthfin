import { router } from 'expo-router';
import { Ban, Lock, Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import {
  AppText,
  Button,
  Card,
  CategoryIcon,
  Checkbox,
  IconButton,
  MissingBox,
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
import { useLargeText } from '@/lib/hooks/useLargeText';
import { useToday } from '@/lib/hooks/useToday';
import { useT } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { colors, radius, sizes, space } from '@/theme';
import { askToSave, useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';

import { newKey, type DebtDraft } from './draft';
import { useOnboarding } from './OnboardingContext';
import { useStepChanged } from './useStepChanged';

/** Mockup 5: What debts are you paying off? (step 2 of 4) */
export function DebtsScreen() {
  const t = useT();
  const { draft, update } = useOnboarding();
  const today = useToday();
  const largeText = useLargeText();
  // Square tiles: 3 a row (2 with large text), sized from the row's width.
  const [gridWidth, setGridWidth] = useState(0);
  const columns = largeText ? 2 : 3;
  const tileSize = gridWidth > 0 ? (gridWidth - TILE_GAP * (columns - 1)) / columns : 0;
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
      <View style={styles.intro}>
        <AppText variant="h1" accessibilityRole="header">
          {t('onboarding.debts.title')}
        </AppText>
        <AppText color="inkMuted">{t('onboarding.debts.intro')}</AppText>
      </View>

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
              variant="secondary"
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
              <View
                style={styles.grid}
                onLayout={(e: LayoutChangeEvent) => setGridWidth(e.nativeEvent.layout.width)}
              >
                {tileSize > 0
                  ? suggestions.map((suggestion) => (
                      <Pressable
                        key={suggestion.name}
                        accessibilityRole="button"
                        accessibilityLabel={t('common.addName', { name: suggestion.name })}
                        onPress={() => openForm(suggestion)}
                        style={({ pressed }) => [
                          styles.tile,
                          { width: tileSize, minHeight: tileSize },
                          pressed && styles.pressed,
                        ]}
                      >
                        <View style={styles.plus}>
                          <Plus size={14} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
                        </View>
                        <CategoryIcon icon={suggestion.icon} type="debt_payment" />
                        <AppText variant="label" align="center">
                          {suggestion.name}
                        </AppText>
                      </Pressable>
                    ))
                  : null}
              </View>
            </View>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('onboarding.debts.addAnother')}
            onPress={() => openForm()}
            style={({ pressed }) => [styles.dashed, pressed && styles.pressed]}
          >
            <AppText variant="label" color="evergreen">
              {t('onboarding.debts.addAnotherButton')}
            </AppText>
          </Pressable>
          {/* The other answer, until a debt is added. */}
          {debts.length === 0 ? (
            <MissingBox missing={needAnswer} style={styles.noneBox}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel={t('onboarding.debts.none')}
                accessibilityState={{ checked: noDebts }}
                onPress={() => setNoDebts((on) => !on)}
                style={({ pressed }) => [
                  styles.none,
                  noDebts && styles.noneSelected,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.noneIcon}>
                  <Ban
                    size={sizes.iconSmall}
                    color={colors.evergreen}
                    strokeWidth={sizes.iconStroke}
                  />
                </View>
                <AppText variant="bodyStrong" style={styles.flex}>
                  {t('onboarding.debts.none')}
                </AppText>
                <Checkbox checked={noDebts} />
              </Pressable>
            </MissingBox>
          ) : null}
        </>
      )}

      <Card tone="mint" style={styles.info}>
        <Lock size={14} color={colors.inkMuted} strokeWidth={2} />
        <AppText variant="caption" color="inkMuted" style={styles.flex}>
          {t('onboarding.debts.noBank')}
        </AppText>
      </Card>
    </Screen>
  );
}

const TILE_GAP = space.sm;

const styles = StyleSheet.create({
  intro: { gap: space.sm },
  flex: { flex: 1, gap: space.xs + 2 },
  debtRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingRight: space.sm },
  form: { gap: space.md },
  suggestions: { gap: space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: TILE_GAP },
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    padding: space.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  plus: { position: 'absolute', top: space.sm, right: space.sm },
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
  pressed: { backgroundColor: colors.mintWash },
  none: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 64,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  noneBox: { borderRadius: radius.xl },
  noneSelected: {
    backgroundColor: colors.mintWash,
    borderColor: colors.evergreen,
    borderWidth: 1.5,
  },
  noneIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: colors.mintWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
});
