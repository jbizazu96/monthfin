import { router } from 'expo-router';
import {
  Car,
  ChevronLeft,
  ChevronRight,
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
  Screen,
  StepHeader,
  TextField,
} from '@/components';
import { addMonthsToKey, formatMonth, formatMoney, monthsBetween, toMonthKey } from '@/lib/money';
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
  example: string;
}

const MAX_MONTHS = 120;

/**
 * Mockup 7: goals (step 4 of 4). Any number of goals: tap a suggestion (or "Add another goal")
 * to open a small form with an empty amount (only an example shows), then "Add goal".
 */
export function GoalScreen() {
  const { draft, update } = useOnboarding();
  const currentMonth = toMonthKey(new Date());
  const [goals, setGoals] = useState<GoalDraft[]>(draft.goals);
  const [form, setForm] = useState<GoalForm | null>(null);
  const [formKey, setFormKey] = useState(0);
  // How the open form started, so just opening it (or tapping an idea) isn't a change.
  const [formStart, setFormStart] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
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
      example: '$3,000',
    });
  }

  /** The list with the open form's goal in it, or null (reason shown) if it isn't complete. */
  function withForm(): GoalDraft[] | null {
    if (!form) return goals;
    if (!form.name.trim()) {
      setError('Give your goal a name.');
      return null;
    }
    if (!form.targetCents) {
      setError('Add how much you want to reach.');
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

  const months = form ? monthsBetween(currentMonth, form.targetMonth) : 0;
  const pace = form ? goalMonthly(form, currentMonth) : 0;

  return (
    <Screen
      footer={
        <>
          <Button label="Continue" onPress={next} disabled={form !== null} />
          {goals.length === 0 && form === null ? (
            <Button variant="text" label="Skip for now" onPress={next} />
          ) : null}
        </>
      }
    >
      <StepHeader step={4} onBack={() => router.back()} />
      <View style={styles.intro}>
        <AppText variant="h1" accessibilityRole="header">
          Set your goals
        </AppText>
        <AppText color="inkMuted">Add as many as you like. You can change them later.</AppText>
      </View>

      {goals.map((goal) => {
        const monthly = goalMonthly(goal, currentMonth);
        return (
          <Card key={goal.key} style={styles.goalRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Change ${goal.name}`}
              onPress={() => open({ ...goal, example: '$5,000' })}
              style={styles.flex}
            >
              <AppText variant="bodyStrong">{goal.name}</AppText>
              <AppText variant="caption" color="inkMuted">
                {formatMoney(goal.targetCents ?? 0, { whole: true })} by{' '}
                {formatMonth(goal.targetMonth, 'MMM yyyy')}
                {monthly > 0 ? ` · ${formatMoney(monthly, { whole: true })} a month` : ''}
              </AppText>
            </Pressable>
            <IconButton
              accessibilityLabel={`Remove ${goal.name}`}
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
              label="Goal name"
              placeholder="e.g. New laptop"
              value={form.name}
              maxLength={40}
              autoCapitalize="sentences"
              onChangeText={(name) => setForm({ ...form, name })}
            />
          )}
          <View style={styles.fieldRow}>
            <View style={styles.flex}>
              <AppText variant="label" color="inkMuted">
                {form.kind === 'pay_off' ? 'Balance' : 'How much?'}
              </AppText>
              {form.kind === 'pay_off' ? (
                <View style={styles.valueBox}>
                  <AppText>{formatMoney(form.targetCents ?? 0, { whole: true })}</AppText>
                </View>
              ) : (
                <MoneyInput
                  size="field"
                  placeholder={form.example}
                  cents={form.targetCents}
                  onChange={(targetCents) => setForm({ ...form, targetCents })}
                  accessibilityLabel="Goal amount"
                />
              )}
            </View>
            <View style={styles.flex}>
              <AppText variant="label" color="inkMuted">
                By when?
              </AppText>
              <View style={styles.monthBox}>
                <IconButton
                  accessibilityLabel="One month earlier"
                  onPress={() =>
                    months > 1 &&
                    setForm({ ...form, targetMonth: addMonthsToKey(form.targetMonth, -1) })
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
                  {formatMonth(form.targetMonth, 'MMM yyyy')}
                </AppText>
                <IconButton
                  accessibilityLabel="One month later"
                  onPress={() =>
                    months < MAX_MONTHS &&
                    setForm({ ...form, targetMonth: addMonthsToKey(form.targetMonth, 1) })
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
            <AppText variant="caption" color="evergreen">
              That’s {formatMoney(pace, { whole: true })} a month. We’ll add it to your plan.
            </AppText>
          ) : form.kind === 'pay_off' ? (
            <AppText variant="caption" color="inkMuted">
              Your monthly payment already goes toward this.
            </AppText>
          ) : null}
          {error ? (
            <AppText variant="caption" color="amberInk" accessibilityLiveRegion="polite">
              {error}
            </AppText>
          ) : null}
          <View style={styles.fieldRow}>
            <Button
              variant="secondary"
              label="Cancel"
              onPress={() =>
                typedForm
                  ? askToSave(saveForm, closeForm, { title: 'Save this goal?' })
                  : closeForm()
              }
              style={styles.flex}
            />
            <Button
              label={form.key ? 'Save goal' : 'Add goal'}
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
                Ideas. Tap one to add it.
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
                        accessibilityLabel={`Add ${suggestion.name}`}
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
            accessibilityLabel="Add another goal"
            onPress={openNew}
            style={({ pressed }) => [styles.dashed, pressed && styles.pressed]}
          >
            <AppText variant="label" color="evergreen">
              + Add another goal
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
  monthBox: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: sizes.inputHeight,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  month: { flex: 1 },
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
