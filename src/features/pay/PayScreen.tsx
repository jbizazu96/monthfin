import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  MoneyInput,
  NavHeader,
  Screen,
  SegmentedControl,
  TextField,
} from '@/components';
import { PAY_LIMITS, type PayBasis } from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { space } from '@/theme';

import { readPayForm, startPayForm, toPayParams, type PayForm } from './logic';

const BASES: { value: PayBasis; label: string }[] = [
  { value: 'hourly', label: 'By the hour' },
  { value: 'yearly', label: 'Yearly salary' },
];

const digits = (text: string) => text.replace(/[^0-9.]/g, '');

/**
 * Pay calculator, step 1 (design: MonthFin-pay-calculator-flow.pdf). Hourly rate or yearly
 * salary (hourly first), the hours they work a week (typed, no guess), overtime for hourly pay;
 * a year is always 52 weeks.
 * A calculator only: nothing is saved, so leaving never asks.
 */
export function PayScreen() {
  const [form, setForm] = useState<PayForm>(() => startPayForm());
  const { problem, problemField, input } = readPayForm(form);
  // What's missing, shown once "See my pay" is tapped (the button is never greyed out).
  const [missing, setMissing] = useState<'amount' | 'hours' | null>(null);
  const hourly = form.basis === 'hourly';

  const change = (changes: Partial<PayForm>) => {
    setForm({ ...form, ...changes });
    setMissing(null);
  };

  function seeMyPay() {
    if (input) {
      router.push({ pathname: '/pay/result', params: toPayParams(input) });
      return;
    }
    if (problem) return; // Already shown, with its box outlined.
    setMissing(!form.amountCents ? 'amount' : 'hours');
  }

  return (
    <Screen
      footer={
        <>
          <Button label="See my pay" onPress={seeMyPay} />
          <AppText variant="caption" color="inkMuted" align="center">
            This is a calculator only. Nothing is added to your budget.
          </AppText>
        </>
      }
    >
      <NavHeader title="Pay calculator" left={{ label: 'Back', onPress: () => goBack('/') }} />
      <AppText color="inkMuted">
        Type your pay and hours. We’ll show what it works out to per hour, week and month, before
        taxes.
      </AppText>

      <View style={styles.field}>
        <AppText variant="label" color="inkMuted">
          How are you paid?
        </AppText>
        <SegmentedControl
          options={BASES}
          value={form.basis}
          // The amount means something else for the other way of being paid, so it empties.
          onChange={(basis) =>
            basis !== form.basis && setForm({ ...form, basis, amountCents: null })
          }
          accessibilityLabel="How are you paid?"
        />
      </View>

      <View style={styles.field}>
        <AppText variant="label" color="inkMuted">
          {hourly ? 'Pay an hour' : 'Yearly salary'}
        </AppText>
        <MoneyInput
          size="field"
          cents={form.amountCents}
          placeholder={hourly ? '$23.00' : '$60,000'}
          onChange={(amountCents) => change({ amountCents })}
          accessibilityLabel={hourly ? 'Pay an hour' : 'Yearly salary'}
          error={missing === 'amount'}
        />
      </View>

      <TextField
        label="Hours a week"
        placeholder="e.g. 40"
        value={form.hours}
        onChangeText={(hours) => change({ hours: digits(hours) })}
        keyboardType="decimal-pad"
        inputMode="decimal"
        maxLength={5}
        hint="Your usual hours, not counting overtime. A year counts as 52 weeks."
        error={missing === 'hours' ? 'Type the hours you work a week.' : problemField === 'hours'}
      />

      {hourly ? (
        <TextField
          label="Overtime hours a week (optional)"
          placeholder="0"
          value={form.overtime}
          onChangeText={(overtime) => change({ overtime: digits(overtime) })}
          keyboardType="decimal-pad"
          inputMode="decimal"
          maxLength={4}
          hint={`Paid at 1.5 times your rate. Up to ${PAY_LIMITS.overtime} hours.`}
          error={problemField === 'overtime'}
        />
      ) : null}

      {problem || missing === 'amount' ? (
        <AppText color="overInk" accessibilityLiveRegion="polite">
          {problem ?? (hourly ? 'Type your pay an hour.' : 'Type your yearly salary.')}
        </AppText>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.xs + 2 },
});
