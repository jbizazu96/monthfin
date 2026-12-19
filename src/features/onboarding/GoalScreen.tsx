import { router } from 'expo-router';
import {
  Car,
  GraduationCap,
  House,
  Plane,
  Shield,
  Target,
  TrendingUp,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  Chip,
  IconButton,
  MoneyInput,
  MonthField,
  Screen,
  StepHeader,
  TextField,
} from '@/components';
import { useT, type TextKey } from '@/lib/i18n';
import { addMonthsToKey, formatMonth, formatMoney, toMonthKey } from '@/lib/money';
import { colors, radius, sizes, space } from '@/theme';
import { askToSave, useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';

import { newKey, type GoalDraft } from './draft';
import { goalSuggestions, type GoalSuggestion } from './goals';
import { useOnboarding } from './OnboardingContext';
import { goalMonthly } from './plan';
import { useStepChanged } from './useStepChanged';

const ICONS: Record<string, LucideIcon> = {
  emergency: Shield,
  vacation: Plane,
  home: House,
  car: Car,
  education: GraduationCap,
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

  const debtsByKey = Object.fromEntries(draft.debts.map((debt) => [debt.key, debt]));
  const suggestions = goalSuggestions(draft.debts, goals);

  function open(next: GoalForm) {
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
    useStepChanged({ goals, form: typedForm }, { goals: draft.goals, form: null }),
    () => {
      const list = typedForm ? withForm() : goals;
      if (!list) return false;
      update({ goals: list });
      return true;
    },
  );

  function next() {
    update({ goals });
    router.push('/reminders');
  }

  const pace = form ? goalMonthly(form, currentMonth) : 0;

  return (
    <Screen
      footer={
        <>
          <Button label={t('common.continue')} onPress={next} disabled={form !== null} />
          {goals.length === 0 && form === null ? (
            <Button variant="text" label={t('common.skip')} onPress={next} />
          ) : null}
        </>
      }
    >
      <StepHeader step={4} onBack={() => router.back()} />
      <View style={styles.intro}>
        <AppText variant="h1" accessibilityRole="header">
          {t('onboarding.goals.title')}
        </AppText>
        <AppText color="inkMuted">{t('onboarding.goals.intro')}</AppText>
      </View>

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
                <X size={sizes.iconSmall} color={colors.inkMuted} strokeWidth={sizes.iconStroke} />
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
                  form.kind === 'pay_off' ? 'onboarding.goals.balance' : 'onboarding.goals.howMuch',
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
              variant="secondary"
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
              <View style={styles.grid}>
                {suggestions.map((suggestion) => {
                  const Icon =
                    suggestion.kind === 'pay_off' ? TrendingUp : (ICONS[suggestion.id] ?? Target);
                  return (
                    <View key={suggestion.id} style={styles.cell}>
                      <Chip
                        shape="tile"
                        label={suggestion.name}
                        accessibilityLabel={t('common.addName', { name: suggestion.name })}
                        onPress={() => openSuggestion(suggestion)}
                        icon={
                          <Icon
                            size={sizes.iconSmall}
                            color={colors.evergreen}
                            strokeWidth={sizes.iconStroke}
                          />
                        }
                      />
                    </View>
                  );
                })}
              </View>
            </View>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('onboarding.goals.addAnother')}
            onPress={openNew}
            style={({ pressed }) => [styles.dashed, pressed && styles.pressed]}
          >
            <AppText variant="label" color="evergreen">
              {t('onboarding.goals.addAnotherButton')}
            </AppText>
          </Pressable>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.sm },
  flex: { flex: 1, gap: space.xs + 2 },
  goalRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingRight: space.sm },
  form: { gap: space.md },
  fieldRow: { flexDirection: 'row', gap: space.md },
  suggestions: { gap: space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  cell: { width: '48%', flexGrow: 1 },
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
  pressed: { backgroundColor: colors.mintWash },
});
