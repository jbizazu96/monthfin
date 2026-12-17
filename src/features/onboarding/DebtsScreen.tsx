import { router } from 'expo-router';
import { Lock, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Chip, IconButton, Money, Screen, StepHeader } from '@/components';
import { ordinal } from '@/features/bills/logic';
import { DebtFields } from '@/features/debts/DebtFields';
import {
  DEBT_SUGGESTIONS,
  debtFormFrom,
  readDebtForm,
  type DebtFormState,
  type DebtSuggestion,
} from '@/features/debts/debtForm';
import { useToday } from '@/lib/hooks/useToday';
import { formatMoney } from '@/lib/money';
import { colors, radius, sizes, space } from '@/theme';

import { newKey, type DebtDraft } from './draft';
import { useOnboarding } from './OnboardingContext';

/** Mockup 5: What debts are you paying off? (step 2 of 4) */
export function DebtsScreen() {
  const { draft, update } = useOnboarding();
  const today = useToday();
  const [debts, setDebts] = useState<DebtDraft[]>(draft.debts);
  const [form, setForm] = useState<DebtFormState | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [error, setError] = useState<string | null>(null);

  function addDebt() {
    if (!form) return;
    const result = readDebtForm(form);
    if ('error' in result) {
      setError(result.error);
      return;
    }
    setError(null);
    setDebts((list) => [...list, { ...result.debt, key: newKey('debt') }]);
    setForm(null);
  }

  function openForm(suggestion?: DebtSuggestion) {
    setError(null);
    setForm(debtFormFrom(suggestion));
    setFormKey((k) => k + 1);
  }

  // Suggestions not added yet (by name, so "Car loan" disappears once there is one).
  const added = new Set(debts.map((debt) => debt.name.trim().toLowerCase()));
  const suggestions = DEBT_SUGGESTIONS.filter((s) => !added.has(s.name.toLowerCase()));

  function next() {
    // Drop pay-off goals whose debt was removed here.
    const goals = draft.goals.filter(
      (goal) => !goal.debtKey || debts.some((d) => d.key === goal.debtKey),
    );
    update({ debts, goals });
    router.push('/budget');
  }

  return (
    <Screen
      footer={
        <>
          <Button label="Continue" onPress={next} disabled={form !== null} />
          {debts.length === 0 && form === null ? (
            <Button variant="text" label="Skip for now" onPress={next} />
          ) : null}
        </>
      }
    >
      <StepHeader step={2} onBack={() => router.back()} />
      <View style={styles.intro}>
        <AppText variant="h1" accessibilityRole="header">
          What debts are you paying off?
        </AppText>
        <AppText color="inkMuted">
          Add them now or later. We use them to show your debt-free date.
        </AppText>
      </View>

      {debts.map((debt) => (
        <Card key={debt.key} style={styles.debtRow}>
          <View style={styles.flex}>
            <AppText variant="bodyStrong">{debt.name}</AppText>
            <AppText variant="caption" color="inkMuted">
              {formatMoney(debt.minPaymentCents, { whole: true })} a month, due the{' '}
              {ordinal(debt.dueDay)}
              {debt.interestRate !== undefined ? ` · ${debt.interestRate}%` : ''}
            </AppText>
          </View>
          <Money cents={debt.balanceCents} whole />
          <IconButton
            accessibilityLabel={`Remove ${debt.name}`}
            onPress={() => setDebts((list) => list.filter((d) => d.key !== debt.key))}
            icon={
              <X size={sizes.iconSmall} color={colors.inkMuted} strokeWidth={sizes.iconStroke} />
            }
          />
        </Card>
      ))}

      {form ? (
        <Card key={formKey} style={styles.form}>
          <DebtFields form={form} onChange={setForm} today={today} />
          {error ? (
            <AppText variant="caption" color="amberInk" accessibilityLiveRegion="polite">
              {error}
            </AppText>
          ) : null}
          <View style={styles.fieldRow}>
            <Button
              variant="secondary"
              label="Cancel"
              onPress={() => {
                setForm(null);
                setError(null);
              }}
              style={styles.flex}
            />
            <Button label="Add debt" onPress={addDebt} style={styles.flex} />
          </View>
        </Card>
      ) : (
        <>
          {suggestions.length > 0 ? (
            <View style={styles.suggestions}>
              <AppText variant="caption" color="inkMuted">
                Common debts. Tap one to add it.
              </AppText>
              <View style={styles.chips}>
                {suggestions.map((suggestion) => (
                  <Chip
                    key={suggestion.name}
                    label={`+ ${suggestion.name}`}
                    accessibilityLabel={`Add ${suggestion.name}`}
                    selected={false}
                    onPress={() => openForm(suggestion)}
                  />
                ))}
              </View>
            </View>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add another debt"
            onPress={() => openForm()}
            style={({ pressed }) => [styles.dashed, pressed && styles.pressed]}
          >
            <AppText variant="label" color="evergreen">
              + Add another debt
            </AppText>
          </Pressable>
        </>
      )}

      <Card tone="mint" style={styles.info}>
        <Lock size={14} color={colors.inkMuted} strokeWidth={2} />
        <AppText variant="caption" color="inkMuted" style={styles.flex}>
          No bank connection, ever. MonthFin only knows what you type, and we never sell your data.
        </AppText>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.sm },
  flex: { flex: 1, gap: space.xs + 2 },
  debtRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingRight: space.sm },
  form: { gap: space.md },
  suggestions: { gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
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
  info: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
});
