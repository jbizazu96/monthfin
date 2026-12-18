import { addMonths } from 'date-fns';
import { StyleSheet, View } from 'react-native';

import { AppText, Chip, DateField, MoneyInput, TextField } from '@/components';
import { ordinal } from '@/features/bills/logic';
import { parseDateKey, toDateKey } from '@/lib/money';
import { space } from '@/theme';
import type { DateKey } from '@/types';

import { DEBT_FORM_ERRORS, type DebtFormState } from './debtForm';

interface Props {
  form: DebtFormState;
  onChange: (form: DebtFormState) => void;
  today: DateKey;
  /** The earliest due date allowed (default today; editing a late payment allows its date). */
  earliest?: DateKey;
  /** The form's message: the box it is about gets a red outline. */
  error?: string | null;
}

/**
 * The debt fields, the same in onboarding (mockup 5) and when adding a debt later: name, loan
 * or credit card, left to pay, monthly payment, interest and the next due date.
 */
export function DebtFields({ form, onChange, today, earliest = today, error }: Props) {
  const missing = (key: keyof typeof DEBT_FORM_ERRORS) => error === DEBT_FORM_ERRORS[key];
  return (
    <View style={styles.fields}>
      <TextField
        label="Name"
        placeholder="Car loan"
        value={form.name}
        error={missing('name')}
        maxLength={40}
        autoCapitalize="sentences"
        onChangeText={(name) => onChange({ ...form, name })}
      />
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Kind of debt">
        <Chip
          label="Loan"
          selected={form.type === 'debt'}
          onPress={() => onChange({ ...form, type: 'debt' })}
        />
        <Chip
          label="Credit card"
          selected={form.type === 'credit_card'}
          onPress={() => onChange({ ...form, type: 'credit_card' })}
        />
      </View>
      <View style={styles.row}>
        <View style={styles.flex}>
          <AppText variant="label" color="inkMuted">
            Left to pay
          </AppText>
          <MoneyInput
            size="field"
            cents={form.balanceCents}
            placeholder={form.examples.balance}
            onChange={(balanceCents) => onChange({ ...form, balanceCents })}
            error={missing('balance')}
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
            onChange={(minPaymentCents) => onChange({ ...form, minPaymentCents })}
            error={missing('payment')}
            accessibilityLabel="Monthly payment"
          />
        </View>
      </View>
      <TextField
        label="Interest % (optional)"
        placeholder={form.examples.rate}
        keyboardType="decimal-pad"
        value={form.rate}
        error={missing('rate')}
        maxLength={6}
        onChangeText={(rate) => onChange({ ...form, rate })}
      />
      <DateField
        label="Next due date"
        placeholder="Pick a date"
        value={form.nextDue}
        error={missing('nextDue')}
        min={earliest}
        max={toDateKey(addMonths(parseDateKey(today), 3))}
        hint={
          form.nextDue
            ? `Every month on the ${ordinal(parseDateKey(form.nextDue).getDate())}`
            : undefined
        }
        onChange={(nextDue) => onChange({ ...form, nextDue })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fields: { gap: space.md },
  row: { flexDirection: 'row', gap: space.md },
  flex: { flex: 1, gap: space.xs + 2 },
});
