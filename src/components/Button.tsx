import { createContext, useContext, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { GlassView } from 'expo-glass-effect';

import { colors, radius, sizes, space } from '@/theme';

import { AppText, type TextColor } from './AppText';
import { useGlass } from './glass';
import { useRevealRequest } from './revealMissing';

/** True inside a footer that floats over the page (Screen's floatFooter): primary buttons go see-through a little. */
export const FloatingFooterContext = createContext(false);

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'celebration'
  | 'text'
  | 'textOnGreen'
  | 'dark'
  | 'danger'
  | 'dangerText'
  | 'dangerSecondary';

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
  danger: 'white',
  dangerText: 'overInk',
  dangerSecondary: 'overInk',
};

/**
 * Primary: evergreen fill, white text, 56 tall, radius 18.
 * Secondary: white with an evergreen border. Celebration: harvest fill, ink text.
 * Text: a plain green link-style button (still 44pt tall for touch). textOnGreen: white, for green screens.
 * Danger: red fill, white text (the confirm button of delete popups).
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
  // Floating over a page: a see-through fill, so the page shows under it (green for primary,
  // yellow for celebration). Text buttons get Apple's clear glass on iOS 26. Josue's choice: the
  // same see-through green on iPhone as on Android (tinted glass came out almost solid).
  // Text buttons (only a name) are always a glass pill (Josue's rule, everywhere): Apple's
  // clear glass on iOS 26, else see-through white with a thin edge.
  const floatStyle = useContext(FloatingFooterContext) ? floatStyles[variant] : undefined;
  const glass = useGlass() && (variant === 'text' || variant === 'dangerText');
  // Save, Continue, Calculate: anything left missing is brought into view (Josue's rule).
  const reveal = useRevealRequest();
  const main = variant === 'primary' || variant === 'celebration';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={
        main
          ? () => {
              onPress();
              reveal();
            }
          : onPress
      }
      style={({ pressed }) => [
        styles.base,
        styles[variant],
        glass ? styles.clear : floatStyle,
        pressed && styles.pressed,
        inactive && styles.disabled,
        style,
      ]}
    >
      {glass ? (
        <GlassView
          glassEffectStyle="regular"
          isInteractive
          style={[StyleSheet.absoluteFill, styles.glass]}
        />
      ) : null}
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

/** Fills of the button variants that can float over a page (Screen's floatFooter). */
const floatStyles: Partial<Record<ButtonVariant, ViewStyle>> = {
  primary: { backgroundColor: colors.evergreenGlass },
  celebration: { backgroundColor: colors.harvestGlass },
  text: { backgroundColor: colors.cardGlass },
  dangerText: { backgroundColor: colors.cardGlass },
};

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
  clear: { backgroundColor: 'transparent' },
  glass: { borderRadius: radius.button },
  secondary: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.evergreen },
  // Cancel beside Save (Josue's rule: Cancel is red, like delete).
  dangerSecondary: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.overInk },
  celebration: { backgroundColor: colors.harvest },
  dark: { backgroundColor: colors.ink },
  // Delete and other things that can't be undone (white on overInk is 6.5:1).
  danger: { backgroundColor: colors.overInk },
  text: {
    minHeight: sizes.touchTarget,
    backgroundColor: colors.cardGlass,
    borderWidth: 1,
    borderColor: colors.glassEdge,
  },
  dangerText: {
    minHeight: sizes.touchTarget,
    backgroundColor: colors.cardGlass,
    borderWidth: 1,
    borderColor: colors.glassEdge,
  },
  textOnGreen: {
    minHeight: sizes.touchTarget,
    backgroundColor: colors.onGreenGlass,
    borderWidth: 1,
    borderColor: colors.onGreenGlassEdge,
  },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.5 },
});
