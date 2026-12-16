import { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import { centsToInput, parseAmountInput } from '@/lib/money';
import { colors, fonts, radius, space, tabularNums } from '@/theme';
import type { Cents } from '@/types';

export interface MoneyInputProps {
  /** null when empty. */
  cents: Cents | null;
  onChange: (cents: Cents | null) => void;
  accessibilityLabel: string;
  placeholder?: string;
  /** 'pill' is the small right-aligned box in lists (budget amounts). */
  size?: 'pill' | 'field';
}

/**
 * A small money box. Keeps the typed text while editing and reports integer cents.
 * Anything that is not a valid amount reports null.
 */
export function MoneyInput({
  cents,
  onChange,
  accessibilityLabel,
  placeholder = '$0',
  size = 'pill',
}: MoneyInputProps) {
  const [text, setText] = useState(cents === null ? '' : `$${centsToInput(cents)}`);
  return (
    <TextInput
      accessibilityLabel={accessibilityLabel}
      value={text}
      onChangeText={(next) => {
        const digits = next.replace(/[^0-9.]/g, '');
        setText(digits === '' ? '' : `$${digits}`);
        onChange(parseAmountInput(digits));
      }}
      keyboardType="decimal-pad"
      inputMode="decimal"
      // Examples read "e.g. $2,000" so they can't be mistaken for an amount already entered.
      placeholder={placeholder === '$0' ? placeholder : `e.g. ${placeholder}`}
      placeholderTextColor={colors.placeholder}
      selectionColor={colors.evergreen}
      maxLength={14}
      maxFontSizeMultiplier={1.6}
      style={[styles.base, size === 'pill' ? styles.pill : styles.field]}
    />
  );
}

const styles = StyleSheet.create({
  base: {
    fontFamily: fonts.semiBold,
    fontSize: 15,
    color: colors.ink,
    backgroundColor: colors.linen,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    ...tabularNums,
  },
  pill: { minWidth: 112, minHeight: 40, paddingHorizontal: space.md, textAlign: 'right' },
  field: {
    minHeight: 52,
    paddingHorizontal: space.lg,
    backgroundColor: colors.card,
    borderRadius: radius.md,
  },
});
