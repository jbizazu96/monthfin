import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { categoryColors, sizes } from '@/theme';

export type RowIconTint = keyof typeof categoryColors;

/**
 * The small round colored icon at the start of a row (Profile, Your account, Reminders).
 * Decorative: screen readers skip it.
 */
export function RowIcon({ icon: Icon, tint }: { icon: LucideIcon; tint: RowIconTint }) {
  const color = categoryColors[tint];
  return (
    <View
      style={[styles.icon, { backgroundColor: color.bg }]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Icon size={sizes.iconSmall} color={color.fg} strokeWidth={sizes.iconStroke} />
    </View>
  );
}

const styles = StyleSheet.create({
  icon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
