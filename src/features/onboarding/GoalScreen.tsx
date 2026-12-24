import { router } from 'expo-router';
import { X, Target } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  CategoryIcon,
  IconButton,
  MoneyInput,
  MonthField,
  Screen,
  StepHeader,
  TextField,
} from '@/components';
import type { IconKey } from '@/components/iconKeys';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { useT, type TextKey } from '@/lib/i18n';
import { addMonthsToKey, formatMonth, formatMoney, toMonthKey } from '@/lib/money';
import { colors, radius, sizes, space } from '@/theme';
import { askToSave, useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';

import { OnboardingHero } from './OnboardingHero';
import { newKey, type GoalDraft } from './draft';
import { goalSuggestions, type GoalSuggestion } from './goals';
import { useOnboarding } from './OnboardingContext';
import { goalMonthly } from './plan';
import { NoneChoice, SuggestionTiles } from './SuggestionTiles';
import { useStepChanged } from './useStepChanged';

/** Each savings idea's icon on its tile. */
const ICONS: Record<string, IconKey> = {
  emergency: 'shield',
  vacation: 'plane',
  home: 'house',
  car: 'car',
  education: 'graduation-cap',
};

/** The goal being added or changed. `key` is set when changing one already in the list. */
interface GoalForm {
  key?: string;
  kind: GoalDraft['kind'];
  name: string;
  targetCents: number | null;
  targetMonth: string;
  debtKey?: string;
  /** Example amount shown in the empty box. */
  example: number | null;
}

const MAX_MONTHS = 120;

/**
 * Mockup 7: goals (step 4 of 4). Any number of goals: tap a suggestion (or "Add another goal")
 * to open a small form with an empty amount (only an example shows), then "Add goal".
 */
export function GoalScreen() {
  const t = useT();
  const { draft, update } = useOnboarding();
  const currentMonth = toMonthKey(new Date());
  const [goals, setGoals] = useState<GoalDraft[]>(draft.goals);
  const [form, setForm] = useState<GoalForm | null>(null);
  const [formKey, setFormKey] = useState(0);
  // How the open form started, so just opening it (or tapping an idea) isn't a change.
  const [formStart, setFormStart] = useState<string | null>(null);
  const [error, setError] = useState<TextKey | null>(null);
  const typedForm = form && JSON.stringify(form) !== formStart ? form : null;
  // Josue's rule: the step needs an answer, a goal or "I don't have a goal yet" (no Skip).
  const [noGoals, setNoGoals] = useState(draft.noGoals);
  const [tried, setTried] = useState(false);
  const needAnswer = tried && goals.length === 0 && !noGoals;

  const debtsByKey = Object.fromEntries(draft.debts.map((debt) => [debt.key, debt]));
  const suggestions = goalSuggestions(draft.debts, goals);

  function open(next: GoalForm) {
    setNoGoals(false);
    setError(null);
    setForm(next);
    setFormStart(JSON.stringify(next));
    setFormKey((k) => k + 1);
  }

  function openSuggestion(suggestion: GoalSuggestion) {
    const debt = suggestion.debtKey ? debtsByKey[suggestion.debtKey] : undefined;
    open({
      kind: suggestion.kind,
      name: suggestion.name,
      // Pay-off goals aim at the debt's balance; savings goals start empty.
      targetCents: debt ? debt.balanceCents : null,
      targetMonth: addMonthsToKey(currentMonth, suggestion.months),
      debtKey: suggestion.debtKey,
      example: suggestion.example,
    });
  }

  function openNew() {
    open({
      kind: 'save',
      name: '',
      targetCents: null,
      targetMonth: addMonthsToKey(currentMonth, 12),
      example: 300000,
    });
  }

  /** The list with the open form's goal in it, or null (reason shown) if it isn't complete. */
  function withForm(): GoalDraft[] | null {
    if (!form) return goals;
    if (!form.name.trim()) {
      setError('onboarding.goals.nameMissing');
      return null;
    }
    if (!form.targetCents) {
      setError('onboarding.goals.amountMissing');
      return null;
    }
    const goal: GoalDraft = {
      key: form.key ?? newKey('goal'),
      kind: form.kind,
      name: form.name.trim(),
      targetCents: form.targetCents,
      targetMonth: form.targetMonth,
      ...(form.debtKey ? { debtKey: form.debtKey } : {}),
    };
    setError(null);
    return form.key ? goals.map((g) => (g.key === form.key ? goal : g)) : [...goals, goal];
  }

  function saveForm(): boolean {
    const list = withForm();
    if (!list) return false;
    setGoals(list);
    setForm(null);
    return true;
  }

  function closeForm() {
    setForm(null);
    setError(null);
  }

  // Going back with goals changed (or a goal typed in the form) asks YES / NO to keep them.
  useUnsavedChanges(
    useStepChanged(
      { goals, form: typedForm, noGoals },
      { goals: draft.goals, form: null, noGoals: draft.noGoals },
    ),
    () => {
      const list = typedForm ? withForm() : goals;
      if (!list) return false;
      keep(list);
      return true;
    },
  );

  function keep(list: GoalDraft[]) {
    update({ goals: list, noGoals: list.length === 0 && noGoals });
  }

  function next() {
    if (goals.length === 0 && !noGoals) {
      setTried(true);
      return;
    }
    keep(goals);
    router.push('/reminders');
  }

  const pace = form ? goalMonthly(form, currentMonth) : 0;

  return (
    <Screen
      backdrop={<WashBackdrop color={colors.mintWash} />}
      floatFooter
      footer={
        <>
          {needAnswer ? (
            <AppText color="overInk" align="center" accessibilityLiveRegion="polite">
              {t('onboarding.goals.needAnswer')}
            </AppText>
          ) : null}
          <Button label={t('common.continue')} onPress={next} disabled={form !== null} />
        </>
      }
    >
      <StepHeader step={4} onBack={() => router.back()} />
      <Rise order={0}>
        <OnboardingHero
          icon={Target}
          title={t('onboarding.goals.title')}
          intro={t('onboarding.goals.intro')}
        />
      </Rise>
      <Rise order={1} style={styles.body}>
        {goals.map((goal) => {
          const monthly = goalMonthly(goal, currentMonth);
          return (
            <Card key={goal.key} style={styles.goalRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('onboarding.goals.change', { name: goal.name })}
                onPress={() => open({ ...goal, example: 500000 })}
                style={styles.flex}
              >
                <AppText variant="bodyStrong">{goal.name}</AppText>
                <AppText variant="caption" color="inkMuted">
                  {t('onboarding.goals.rowDetail', {
                    amount: formatMoney(goal.targetCents ?? 0, { whole: true }),
                    month: formatMonth(goal.targetMonth, 'MMM yyyy'),
                  })}
                  {monthly > 0
                    ? ` · ${t('common.aMonth', { amount: formatMoney(monthly, { whole: true }) })}`
                    : ''}
                </AppText>
              </Pressable>
              <IconButton
                accessibilityLabel={t('common.remove', { name: goal.name })}
                onPress={() => {
                  setGoals((list) => list.filter((g) => g.key !== goal.key));
                  if (form?.key === goal.key) setForm(null);
                }}
                icon={
                  <X
                    size={sizes.iconSmall}
                    color={colors.inkMuted}
                    strokeWidth={sizes.iconStroke}
                  />
                }
              />
            </Card>
          );
        })}

        {form ? (
          <Card key={formKey} style={styles.form}>
            {form.kind === 'pay_off' ? (
              <AppText variant="bodyStrong">{form.name}</AppText>
            ) : (
              <TextField
                label={t('onboarding.goals.goalName')}
                placeholder={t('onboarding.goals.goalExample')}
                value={form.name}
                error={error === 'onboarding.goals.nameMissing'}
                maxLength={40}
                autoCapitalize="sentences"
                onChangeText={(name) => {
                  setForm({ ...form, name });
                  setError(null);
                }}
              />
            )}
            <View style={styles.fieldRow}>
              <View style={styles.flex}>
                <AppText variant="label" color="inkMuted">
                  {t(
                    form.kind === 'pay_off'
                      ? 'onboarding.goals.balance'
                      : 'onboarding.goals.howMuch',
                  )}
                </AppText>
                {form.kind === 'pay_off' ? (
                  <View style={styles.valueBox}>
                    <AppText>{formatMoney(form.targetCents ?? 0, { whole: true })}</AppText>
                  </View>
                ) : (
                  <MoneyInput
                    size="field"
                    placeholder={form.example ?? undefined}
                    cents={form.targetCents}
                    onChange={(targetCents) => {
                      setForm({ ...form, targetCents });
                      setError(null);
                    }}
                    error={error === 'onboarding.goals.amountMissing'}
                    accessibilityLabel={t('onboarding.goals.goalAmount')}
                  />
                )}
              </View>
              <View style={styles.flex}>
                <MonthField
                  label={t('onboarding.goals.byWhen')}
                  value={form.targetMonth}
                  min={addMonthsToKey(currentMonth, 1)}
                  max={addMonthsToKey(currentMonth, MAX_MONTHS)}
                  onChange={(targetMonth) => setForm({ ...form, targetMonth })}
                />
              </View>
            </View>
            {pace > 0 ? (
              <AppText variant="caption" color="evergreen">
                {t('onboarding.goals.pace', { amount: formatMoney(pace, { whole: true }) })}
              </AppText>
            ) : form.kind === 'pay_off' ? (
              <AppText variant="caption" color="inkMuted">
                {t('onboarding.goals.payOffNote')}
              </AppText>
            ) : null}
            {error ? (
              <AppText variant="caption" color="overInk" accessibilityLiveRegion="polite">
                {t(error)}
              </AppText>
            ) : null}
            <View style={styles.fieldRow}>
              <Button
                variant="dangerSecondary"
                label={t('common.cancel')}
                onPress={() =>
                  typedForm
                    ? askToSave(saveForm, closeForm, { title: t('onboarding.goals.saveThis') })
                    : closeForm()
                }
                style={styles.flex}
              />
              <Button
                label={t(form.key ? 'onboarding.goals.saveGoal' : 'onboarding.goals.addGoal')}
                onPress={saveForm}
                style={styles.flex}
              />
            </View>
          </Card>
        ) : (
          <>
            {suggestions.length > 0 ? (
              <View style={styles.suggestions}>
                <AppText variant="caption" color="inkMuted">
                  {t('onboarding.goals.ideas')}
                </AppText>
                <SuggestionTiles
                  missing={needAnswer}
                  tiles={suggestions.map((suggestion) => {
                    const debt = suggestion.debtKey ? debtsByKey[suggestion.debtKey] : undefined;
                    return {
                      key: suggestion.id,
                      label: suggestion.name,
                      accessibilityLabel: t('common.addName', { name: suggestion.name }),
                      icon: debt ? (
                        <CategoryIcon
                          name={debt.name}
                          type="debt_payment"
                          accountType={debt.type}
                        />
                      ) : (
                        <CategoryIcon icon={ICONS[suggestion.id]} type="savings_deposit" />
                      ),
                      onPress: () => openSuggestion(suggestion),
                    };
                  })}
                />
              </View>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('onboarding.goals.addAnother')}
              onPress={openNew}
              style={({ pressed }) => [
                styles.dashed,
                needAnswer && styles.dashedMissing,
                pressed && styles.pressed,
              ]}
            >
              <AppText variant="label" color="evergreen">
                {t('onboarding.goals.addAnotherButton')}
              </AppText>
            </Pressable>
            {/* The other answer, until a goal is added. */}
            {goals.length === 0 ? (
              <NoneChoice
                label={t('onboarding.goals.none')}
                checked={noGoals}
                missing={needAnswer}
                onToggle={() => setNoGoals((on) => !on)}
              />
            ) : null}
          </>
        )}
      </Rise>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.lg },
  flex: { flex: 1, gap: space.xs + 2 },
  goalRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingRight: space.sm },
  form: { gap: space.md },
  fieldRow: { flexDirection: 'row', gap: space.md },
  suggestions: { gap: space.sm },
  valueBox: {
    minHeight: sizes.inputHeight,
    borderRadius: radius.md,
    backgroundColor: colors.track,
    paddingHorizontal: space.lg,
    justifyContent: 'center',
  },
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
});
