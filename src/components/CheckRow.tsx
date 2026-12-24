import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, space } from '@/theme';

import { AppText } from './AppText';
import { Checkbox } from './Checkbox';

export interface CheckRowProps {
  title: string;
  subtitle?: string;
  checked: boolean;
  onToggle: () => void;
  /** Checkbox on the left (budget list) or right (reminders list). */
  checkboxSide?: 'left' | 'right';
  right?: ReactNode;
  /** Something before the title, like a round icon (Reminders). */
  left?: ReactNode;
  divider?: boolean;
}

/** A tappable row with a checkbox. The whole row toggles. */
export function CheckRow({
  title,
  subtitle,
  checked,
  onToggle,
  checkboxSide = 'right',
  right,
  left,
  divider,
}: CheckRowProps) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      accessibilityState={{ checked }}
      onPress={onToggle}
      style={({ pressed }) => [styles.row, divider && styles.divider, pressed && styles.pressed]}
    >
      {checkboxSide === 'left' ? <Checkbox checked={checked} /> : null}
      {left}
      <View style={styles.text}>
        <AppText variant="bodyStrong">{title}</AppText>
        {subtitle ? (
          <AppText variant="caption" color="inkMuted">
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right}
      {checkboxSide === 'right' ? <Checkbox checked={checked} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 56,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  divider: { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: colors.divider },
  text: { flex: 1, gap: 2 },
  pressed: { backgroundColor: colors.linen },
});
