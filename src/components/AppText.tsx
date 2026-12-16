import { StyleSheet, Text, type TextProps } from 'react-native';

import { colors, type } from '@/theme';

export type TextVariant = keyof typeof type;
export type TextColor = keyof typeof colors;

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  color?: TextColor;
  align?: 'left' | 'center' | 'right';
}

/**
 * All text in the app goes through this, so fonts and colors always come from the theme.
 * Text scales with the phone's text size setting (Dynamic Type); big headings are capped
 * so they wrap instead of overflowing.
 */
export function AppText({ variant = 'body', color = 'ink', align, style, ...rest }: AppTextProps) {
  const isLarge = variant === 'display' || variant === 'h1';
  return (
    <Text
      maxFontSizeMultiplier={isLarge ? 1.4 : 2}
      {...rest}
      style={[
        type[variant],
        { color: colors[color] },
        align && { textAlign: align },
        styles.base,
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  base: { flexShrink: 1 },
});
