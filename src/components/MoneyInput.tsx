import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, Text, TextInput } from 'react-native';

import { useLanguage, useT } from '@/lib/i18n';
import {
  amountBoxText,
  amountTypedText,
  centsToInput,
  parseAmountInput,
  plainAmountText,
} from '@/lib/money';
import { colors, fonts, radius, space, tabularNums, sizes } from '@/theme';
import type { Cents } from '@/types';
import { useRevealOnFocus, useRevealWhenMissing } from './revealMissing';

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
  const language = useLanguage();
  const t = useT();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const revealRef = useRevealWhenMissing(!!error);
  const revealFocused = useRevealOnFocus();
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
  // French puts " $" after the number: it's drawn beside the typing area, not typed in it.
  const sign = language === 'fr' && text !== '';
  return (
    <Pressable
      ref={revealRef}
      // Tapping the sign (or the box's padding) types in the box too.
      accessible={false}
      onPress={() => input.current?.focus()}
      style={[styles.base, size === 'pill' ? styles.pill : styles.field, error && styles.error]}
    >
      <TextInput
        ref={input}
        accessibilityLabel={accessibilityLabel}
        accessibilityValue={sign ? { text: amountBoxText(plainAmountText(text)) } : undefined}
        value={text}
        onFocus={revealFocused}
        onChangeText={(next) => {
          const plain = plainAmountText(next);
          setText(amountTypedText(plain));
          onChange(parseAmountInput(plain));
        }}
        keyboardType="decimal-pad"
        inputMode="decimal"
        // Examples read "e.g. $2,000" so they can't be mistaken for an amount already entered.
        // The example comes in cents, so it shows in the app's language.
        placeholder={
          placeholder === undefined
            ? amountTypedText('0')
            : t('components.example', { amount: amountBoxText(centsToInput(placeholder)) })
        }
        placeholderTextColor={colors.placeholder}
        selectionColor={colors.evergreen}
        // "$999,999,999.99" or "999 999 999,99": 9 digits, 2 separators, cents (and the sign).
        maxLength={17}
        maxFontSizeMultiplier={1.6}
        // Without a sign after it, the typing area fills the box: shrunk to the number, Android
        // kept its old width when commas were added and cut off the start ("$18,000" showed "8,000").
        style={[styles.input, !sign && styles.inputFill, size === 'pill' && styles.inputPill]}
      />
      {sign ? (
        <Text
          style={styles.sign}
          maxFontSizeMultiplier={1.6}
          importantForAccessibility="no"
          accessibilityElementsHidden
        >
          {'\u00a0$'}
        </Text>
      ) : null}
    </Pressable>
  );
}

function amountText(amount: Cents | null): string {
  return amount === null ? '' : amountTypedText(centsToInput(amount));
}

const text = {
  fontFamily: fonts.semiBold,
  fontSize: 15,
  color: colors.ink,
  ...tabularNums,
};

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.linen,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
  },
  // The typing area is as wide as the number, so the French " $" always follows it; tapping
  // anywhere else in the box types in it too (the box is a Pressable).
  input: { ...text, flexShrink: 1, alignSelf: 'stretch', padding: 0 },
  inputFill: { flexGrow: 1 },
  inputPill: { textAlign: 'right' },
  sign: text,
  error: { borderColor: colors.overBar, borderWidth: sizes.errorBorder },
  pill: { minWidth: 112, minHeight: 40, paddingHorizontal: space.md, justifyContent: 'flex-end' },
  field: {
    minHeight: 52,
    paddingHorizontal: space.lg,
    backgroundColor: colors.card,
    borderRadius: radius.md,
  },
});
