import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { colors, radius, sizes, space } from '@/theme';

import { AppText, type TextColor } from './AppText';

export type ButtonVariant =
  'primary' | 'secondary' | 'celebration' | 'text' | 'textOnGreen' | 'dark';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  icon?: ReactNode;
  /** Extra words for screen readers, e.g. "Creates your account". */
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

const textColor: Record<ButtonVariant, TextColor> = {
  primary: 'white',
  secondary: 'evergreen',
  celebration: 'ink',
  text: 'evergreen',
  textOnGreen: 'white',
  dark: 'white',
};

/**
 * Primary: evergreen fill, white text, 56 tall, radius 18.
 * Secondary: white with an evergreen border. Celebration: harvest fill, ink text.
 * Text: a plain green link-style button (still 44pt tall for touch). textOnGreen: white, for green screens.
 */
export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  icon,
  accessibilityHint,
  style,
}: ButtonProps) {
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        styles[variant],
        pressed && styles.pressed,
        inactive && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={colors[textColor[variant]]} />
      ) : (
        <View style={styles.content}>
          {icon}
          <AppText variant="bodyStrong" color={textColor[variant]} align="center">
            {label}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: sizes.buttonHeight,
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.xl,
    paddingVertical: space.sm,
  },
  content: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  primary: { backgroundColor: colors.evergreen },
  secondary: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.evergreen },
  celebration: { backgroundColor: colors.harvest },
  dark: { backgroundColor: colors.ink },
  text: { minHeight: sizes.touchTarget, backgroundColor: 'transparent' },
  textOnGreen: { minHeight: sizes.touchTarget, backgroundColor: 'transparent' },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.5 },
});
