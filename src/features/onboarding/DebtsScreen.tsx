import { addMonths } from 'date-fns';
import { router } from 'expo-router';
import { Lock, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  Chip,
  DateField,
  IconButton,
  Money,
  MoneyInput,
  Screen,
  StepHeader,
  TextField,
} from '@/components';
import { useToday } from '@/lib/hooks/useToday';
import { formatMoney, parseDateKey, toDateKey } from '@/lib/money';
import { colors, radius, sizes, space } from '@/theme';
import type { Cents, DateKey } from '@/types';

import { newKey, type DebtDraft } from './draft';
import { useOnboarding } from './OnboardingContext';

/** Example amounts shown in the empty boxes, so people see what to type. */
interface DebtExamples {
  balance: string;
  payment: string;
  rate: string;
}

interface Suggestion {
  name: string;
  type: DebtDraft['type'];
  examples: DebtExamples;
}

/** Common debts, offered as one-tap starters (no amounts are filled in). */
const SUGGESTIONS: Suggestion[] = [
  {
    name: 'Car loan',
    type: 'debt',
    examples: { balance: '$12,000', payment: '$350', rate: '6.5' },
  },
  {
    name: 'Student loan',
    type: 'debt',
    examples: { balance: '$20,000', payment: '$250', rate: '5.5' },
  },
  {
    name: 'Credit card',
    type: 'credit_card',
    examples: { balance: '$3,000', payment: '$100', rate: '24' },
  },
  {
    name: 'Personal loan',
    type: 'debt',
    examples: { balance: '$5,000', payment: '$200', rate: '11' },
  },
  {
    name: 'Medical bill',
    type: 'debt',
    examples: { balance: '$1,500', payment: '$100', rate: '0' },
  },
  {
    name: 'Mortgage',
    type: 'debt',
    examples: { balance: '$250,000', payment: '$1,600', rate: '6.8' },
  },
];

const DEFAULT_EXAMPLES: DebtExamples = { balance: '$5,000', payment: '$150', rate: '4.9' };

interface DebtForm {
  examples: DebtExamples;
  name: string;
  type: DebtDraft['type'];
  balanceCents: Cents | null;
  minPaymentCents: Cents | null;
  rate: string;
  nextDue: DateKey | null;
}

const EMPTY_FORM: DebtForm = {
  examples: DEFAULT_EXAMPLES,
  name: '',
  type: 'debt',
  balanceCents: null,
  minPaymentCents: null,
  rate: '',
  nextDue: null,
};

/** "1st", "2nd", "15th", "23rd". */
function ordinal(day: number): string {
  const tens = day % 100;
  if (tens >= 11 && tens <= 13) return `${day}th`;
  return `${day}${['th', 'st', 'nd', 'rd'][day % 10] ?? 'th'}`;
}

/** Turn the form into a debt, or explain what to fix. */
function readForm(form: DebtForm): { debt: Omit<DebtDraft, 'key'> } | { error: string } {
  const name = form.name.trim();
  if (!name) return { error: 'Give this debt a name, like “Car loan”.' };
  if (!form.balanceCents) return { error: 'Add how much is left to pay.' };
  const rate = form.rate.trim() === '' ? undefined : Number(form.rate.replace('%', ''));
  if (rate !== undefined && (!Number.isFinite(rate) || rate < 0 || rate > 100)) {
    return { error: 'Interest should be a percent between 0 and 100, like 4.9.' };
  }
  if (!form.nextDue) return { error: 'Pick the next due date on the calendar.' };
  return {
    debt: {
      name,
      type: form.type,
      balanceCents: form.balanceCents,
      minPaymentCents: form.minPaymentCents ?? 0,
      interestRate: rate,
      dueDay: parseDateKey(form.nextDue).getDate(),
      nextDue: form.nextDue,
    },
  };
}

/** Mockup 5: What debts are you paying off? (step 2 of 4) */
export function DebtsScreen() {
  const { draft, update } = useOnboarding();
  const today = useToday();
  const [debts, setDebts] = useState<DebtDraft[]>(draft.debts);
  const [form, setForm] = useState<DebtForm | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [error, setError] = useState<string | null>(null);

  function addDebt() {
    if (!form) return;
    const result = readForm(form);
    if ('error' in result) {
      setError(result.error);
      return;
    }
    setError(null);
    setDebts((list) => [...list, { ...result.debt, key: newKey('debt') }]);
    setForm(null);
  }

  function openForm(suggestion?: Suggestion) {
    setError(null);
    setForm(
      suggestion
        ? {
            ...EMPTY_FORM,
            name: suggestion.name,
            type: suggestion.type,
            examples: suggestion.examples,
          }
        : EMPTY_FORM,
    );
    setFormKey((k) => k + 1);
  }

  // Suggestions not added yet (by name, so "Car loan" disappears once there is one).
  const added = new Set(debts.map((debt) => debt.name.trim().toLowerCase()));
  const suggestions = SUGGESTIONS.filter((s) => !added.has(s.name.toLowerCase()));

  function next() {
    // Keep the goal from pointing at a debt that was removed.
    const goal =
      draft.goal?.debtKey && !debts.some((d) => d.key === draft.goal?.debtKey) ? null : draft.goal;
    update({ debts, goal });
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
          <TextField
            label="Name"
            placeholder="Car loan"
            value={form.name}
            maxLength={40}
            autoCapitalize="sentences"
            onChangeText={(name) => setForm({ ...form, name })}
          />
          <View
            style={styles.pills}
            accessibilityRole="radiogroup"
            accessibilityLabel="Kind of debt"
          >
            <Chip
              label="Loan"
              selected={form.type === 'debt'}
              onPress={() => setForm({ ...form, type: 'debt' })}
            />
            <Chip
              label="Credit card"
              selected={form.type === 'credit_card'}
              onPress={() => setForm({ ...form, type: 'credit_card' })}
            />
          </View>
          <View style={styles.fieldRow}>
            <View style={styles.flex}>
              <AppText variant="label" color="inkMuted">
                Left to pay
              </AppText>
              <MoneyInput
                size="field"
                cents={form.balanceCents}
                placeholder={form.examples.balance}
                onChange={(balanceCents) => setForm({ ...form, balanceCents })}
                accessibilityLabel="Left to pay"
              />
            </View>
            <View style={styles.flex}>
              <AppText variant="label" color="inkMuted">
                Monthly payment
              </AppText>
              <MoneyInput
                size="field"
                cents={form.minPaymentCents}
                placeholder={form.examples.payment}
                onChange={(minPaymentCents) => setForm({ ...form, minPaymentCents })}
                accessibilityLabel="Monthly payment"
              />
            </View>
          </View>
          <TextField
            label="Interest % (optional)"
            placeholder={form.examples.rate}
            keyboardType="decimal-pad"
            value={form.rate}
            maxLength={6}
            onChangeText={(rate) => setForm({ ...form, rate })}
          />
          <DateField
            label="Next due date"
            placeholder="Pick a date"
            value={form.nextDue}
            min={today}
            max={toDateKey(addMonths(parseDateKey(today), 3))}
            hint={
              form.nextDue
                ? `Every month on the ${ordinal(parseDateKey(form.nextDue).getDate())}`
                : undefined
            }
            onChange={(nextDue) => setForm({ ...form, nextDue })}
          />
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
  pills: { flexDirection: 'row', gap: space.sm },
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
