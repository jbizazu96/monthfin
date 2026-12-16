import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AmountPad, AppText, Button, NavHeader, Screen, SegmentedControl } from '@/components';
import { formatMoney, amountTextToCents } from '@/lib/money';
import { space } from '@/theme';

type Kind = 'expense' | 'income' | 'debt' | 'savings';

const KINDS: { value: Kind; label: string }[] = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
  { value: 'debt', label: 'Debt' },
  { value: 'savings', label: 'Savings' },
];

/**
 * Mockup 12: Quick add. This is the layout only; saving (with the month summary batch)
 * is Milestone 6, so Save is turned off for now.
 */
export function AddScreen() {
  const [kind, setKind] = useState<Kind>('expense');
  const [amount, setAmount] = useState('');

  return (
    <Screen
      scroll={false}
      footer={
        <Button
          label="Save"
          onPress={() => undefined}
          disabled
          accessibilityHint="Saving comes in the next update"
        />
      }
    >
      <NavHeader title="New entry" left={{ label: 'Cancel', onPress: () => router.back() }} />
      <SegmentedControl
        options={KINDS}
        value={kind}
        onChange={setKind}
        accessibilityLabel="Entry type"
      />
      <AppText
        variant="display"
        align="center"
        style={styles.amount}
        accessibilityLiveRegion="polite"
      >
        {formatMoney(amountTextToCents(amount))}
      </AppText>
      <View style={styles.spacer} />
      <AmountPad value={amount} onChange={setAmount} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  amount: { fontSize: 52, marginTop: space.lg },
  spacer: { flex: 1 },
});
