import { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import { useLanguage, useT } from '@/lib/i18n';
import { amountBoxText, centsToInput, parseAmountInput, plainAmountText } from '@/lib/money';
import { colors, fonts, radius, space, tabularNums, sizes } from '@/theme';
import type { Cents } from '@/types';

export interface MoneyInputProps {
  /** null when empty. */
  cents: Cents | null;
  onChange: (cents: Cents | null) => void;
  accessibilityLabel: string;
  /** An example amount in cents, shown as "e.g. $2,000" while the box is empty. */
  placeholder?: Cents;
  /** 'pill' is the small right-aligned box in lists (budget amounts). */
  size?: 'pill' | 'field';
  /** True while the form says this amount is missing: an amber border. */
  error?: boolean;
}

/**
 * A small money box. Keeps the typed text while editing and reports integer cents.
 * Anything that is not a valid amount reports null. Follows `cents` when the form changes it.
 */
export function MoneyInput({
  cents,
  onChange,
  accessibilityLabel,
  placeholder,
  size = 'pill',
  error,
}: MoneyInputProps) {
  // Re-render (and re-format) when the language changes: "$1,234.50" or "1 234,50 $".
  useLanguage();
  const t = useT();
  // Anything that isn't a real amount (null, or a missing value from saved data) shows empty.
  const amount = typeof cents === 'number' && Number.isFinite(cents) ? cents : null;
  const [text, setText] = useState(amountText(amount));
  // When the form changes the amount itself (cleared on a type switch, or filled in),
  // show the new amount. While typing, the amount matches the text, so "12." stays as typed.
  const [shownAmount, setShownAmount] = useState(amount);
  if (amount !== shownAmount) {
    setShownAmount(amount);
    if (amount !== parseAmountInput(plainAmountText(text))) {
      setText(amountText(amount));
    }
  }
  return (
    <TextInput
      accessibilityLabel={accessibilityLabel}
      value={text}
      onChangeText={(next) => {
        const plain = plainAmountText(next);
        setText(amountBoxText(plain));
        onChange(parseAmountInput(plain));
      }}
      keyboardType="decimal-pad"
      inputMode="decimal"
      // Examples read "e.g. $2,000" so they can't be mistaken for an amount already entered.
      // The example comes in cents, so it shows in the app's language.
      placeholder={
        placeholder === undefined
          ? amountBoxText('0')
          : t('components.example', { amount: amountBoxText(centsToInput(placeholder)) })
      }
      placeholderTextColor={colors.placeholder}
      selectionColor={colors.evergreen}
      // "$999,999,999.99" or "999 999 999,99 $": 9 digits, 2 separators, cents, the sign.
      maxLength={17}
      maxFontSizeMultiplier={1.6}
      style={[styles.base, size === 'pill' ? styles.pill : styles.field, error && styles.error]}
    />
  );
}

function amountText(amount: Cents | null): string {
  return amount === null ? '' : amountBoxText(centsToInput(amount));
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
  error: { borderColor: colors.overBar, borderWidth: sizes.errorBorder },
  pill: { minWidth: 112, minHeight: 40, paddingHorizontal: space.md, textAlign: 'right' },
  field: {
    minHeight: 52,
    paddingHorizontal: space.lg,
    backgroundColor: colors.card,
    borderRadius: radius.md,
  },
});
