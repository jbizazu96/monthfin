import type { ReactNode } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { colors, radius, sizes } from '@/theme';

export interface IconButtonProps {
  icon: ReactNode;
  onPress: () => void;
  /** Required: icon-only buttons need words for screen readers. */
  accessibilityLabel: string;
  bordered?: boolean;
}

export function IconButton({ icon, onPress, accessibilityLabel, bordered }: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.base, bordered && styles.bordered, pressed && styles.pressed]}
    >
      {icon}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    width: sizes.touchTarget,
    height: sizes.touchTarget,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bordered: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  pressed: { opacity: 0.6 },
});
