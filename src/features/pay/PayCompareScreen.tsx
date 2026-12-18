import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Chip, MoneyInput, NavHeader, Screen } from '@/components';
import { useRecurring } from '@/lib/firebase';
import { useLargeText } from '@/lib/hooks/useLargeText';
import type { PayFrequency } from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { space } from '@/theme';
import type { Cents } from '@/types';

import { FREQUENCIES, fromPayParams, paycheckFrequency, toPayParams } from './logic';

/**
 * Pay calculator, step 3 (optional): instead of estimating taxes, the take-home from one real
 * paycheck: just what they received.
 */
export function PayCompareScreen() {
  const params = useLocalSearchParams<Record<string, string>>();
  const input = fromPayParams(params);
  const large = useLargeText();
  const session = useHousehold();
  const recurring = useRecurring(session?.household.id ?? '');
  // Starts on how often their own paycheck comes (set in onboarding), until they pick one.
  const [picked, setPicked] = useState<PayFrequency | null>(null);
  const frequency = picked ?? paycheckFrequency(recurring ?? [], session?.user.uid ?? '');
  const [takeHome, setTakeHome] = useState<Cents | null>(null);
  // Shown once Compare is tapped without an amount (the button is never greyed out).
  const [missing, setMissing] = useState(false);

  if (!input) {
    return (
      <Screen>
        <NavHeader
          title="Compare paycheck"
          left={{ label: 'Back', onPress: () => goBack('/pay') }}
        />
        <AppText color="inkMuted">Type your pay first.</AppText>
      </Screen>
    );
  }

  return (
    <Screen
      footer={
        <>
          <Button
            label="Compare"
            onPress={() => {
              if (!takeHome) {
                setMissing(true);
                return;
              }
              router.push({
                pathname: '/pay/keep',
                params: { ...toPayParams(input), freq: frequency, take: String(takeHome) },
              });
            }}
          />
          <Button
            variant="text"
            label="Cancel"
            accessibilityHint="Goes back to Home"
            onPress={() => router.dismissTo('/')}
          />
        </>
      }
    >
      <NavHeader title="Compare paycheck" left={{ label: 'Back', onPress: () => goBack('/pay') }} />
      <AppText color="inkMuted">
        Use a recent paycheck to see how much of your pay you actually keep. No tax math, just your
        real numbers.
      </AppText>

      <View style={styles.field}>
        <AppText variant="label" color="inkMuted">
          How often are you paid?
        </AppText>
        <View style={styles.grid} accessibilityRole="radiogroup">
          {FREQUENCIES.map((option) => (
            <View key={option.value} style={large ? styles.full : styles.cell}>
              <Chip
                shape="tile"
                label={option.label}
                selected={option.value === frequency}
                onPress={() => setPicked(option.value)}
              />
            </View>
          ))}
        </View>
      </View>

      <View style={styles.field}>
        <AppText variant="label" color="inkMuted">
          What you received on one paycheck
        </AppText>
        <MoneyInput
          size="field"
          cents={takeHome}
          placeholder="$1,870.00"
          onChange={(cents) => {
            setTakeHome(cents);
            setMissing(false);
          }}
          error={missing}
          accessibilityLabel="What you received on one paycheck"
        />
        {missing ? (
          <AppText color="overInk" accessibilityLiveRegion="polite">
            Type what you received on one paycheck.
          </AppText>
        ) : null}
        <AppText variant="caption" color="inkMuted">
          Net pay: the amount that reached your bank account after taxes and deductions.
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.xs + 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  // Two a row.
  cell: { flexBasis: '45%', flexGrow: 1 },
  full: { flexBasis: '100%' },
});
