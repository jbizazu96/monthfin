import { useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { colors, fonts, radius, sizes, space, type } from '@/theme';

import { AppText } from './AppText';
import { useRevealOnFocus, useRevealWhenMissing } from './revealMissing';

export interface TextFieldProps extends Omit<TextInputProps, 'style' | 'ref'> {
  label: string;
  /** Hide the label visually but keep it for screen readers. */
  hideLabel?: boolean;
  /** A message under the box, or true for the red outline only (the message is elsewhere). */
  error?: string | boolean | null;
  hint?: string;
  /** Show a "$" before the text; use with keyboardType="decimal-pad". */
  money?: boolean;
  /** A taller box for a few lines of text (with multiline). */
  tall?: boolean;
}

export function TextField({
  label,
  hideLabel,
  error,
  hint,
  money,
  tall,
  onFocus,
  onBlur,
  ...rest
}: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  const revealRef = useRevealWhenMissing(!!error);
  const revealFocused = useRevealOnFocus();
  return (
    <View ref={revealRef} style={styles.container}>
      {hideLabel ? null : (
        <AppText variant="label" color="inkMuted">
          {label}
        </AppText>
      )}
      <View style={[styles.box, focused && styles.focused, !!error && styles.errorBox]}>
        {money ? <AppText style={styles.prefix}>$</AppText> : null}
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={typeof error === 'string' && error ? error : hint}
          placeholderTextColor={colors.placeholder}
          selectionColor={colors.evergreen}
          maxFontSizeMultiplier={2}
          onFocus={(event) => {
            setFocused(true);
            revealFocused();
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          {...rest}
          style={[styles.input, tall && styles.tall]}
        />
      </View>
      {typeof error === 'string' && error ? (
        <AppText variant="caption" color="overInk" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" color="inkMuted">
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.xs + 2 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: sizes.inputHeight,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: space.lg,
  },
  focused: { borderColor: colors.evergreen },
  errorBox: { borderColor: colors.overBar, borderWidth: sizes.errorBorder },
  prefix: { marginRight: 2 },
  input: {
    flex: 1,
    ...type.body,
    fontFamily: fonts.regular,
    color: colors.ink,
    paddingVertical: space.md,
  },
  tall: { minHeight: 140, textAlignVertical: 'top' },
});
