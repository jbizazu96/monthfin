import { useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { colors, fonts, radius, sizes, space, type } from '@/theme';

import { AppText } from './AppText';

export interface TextFieldProps extends Omit<TextInputProps, 'style' | 'ref'> {
  label: string;
  /** Hide the label visually but keep it for screen readers. */
  hideLabel?: boolean;
  error?: string | null;
  hint?: string;
  /** Show a "$" before the text; use with keyboardType="decimal-pad". */
  money?: boolean;
}

export function TextField({
  label,
  hideLabel,
  error,
  hint,
  money,
  onFocus,
  onBlur,
  ...rest
}: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.container}>
      {hideLabel ? null : (
        <AppText variant="label" color="inkMuted">
          {label}
        </AppText>
      )}
      <View style={[styles.box, focused && styles.focused, !!error && styles.errorBox]}>
        {money ? <AppText style={styles.prefix}>$</AppText> : null}
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          placeholderTextColor={colors.placeholder}
          selectionColor={colors.evergreen}
          maxFontSizeMultiplier={2}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          {...rest}
          style={styles.input}
        />
      </View>
      {error ? (
        <AppText variant="caption" color="amberInk" accessibilityLiveRegion="polite">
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
  errorBox: { borderColor: colors.amberBar },
  prefix: { marginRight: 2 },
  input: {
    flex: 1,
    ...type.body,
    fontFamily: fonts.regular,
    color: colors.ink,
    paddingVertical: space.md,
  },
});
