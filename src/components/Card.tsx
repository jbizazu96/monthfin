import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius, space } from '@/theme';

export interface CardProps {
  children: ReactNode;
  /** 'white' is the default card; 'mint' is the info/savings box; 'green' is the hero card. */
  tone?: 'white' | 'mint' | 'green' | 'amber';
  /** Rows inside go edge to edge (use with ListRow). */
  flush?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** White, 1px border, radius 16, padding 16. */
export function Card({ children, tone = 'white', flush, style }: CardProps) {
  return <View style={[styles.base, styles[tone], flush && styles.flush, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.lg, padding: space.lg, overflow: 'hidden' },
  white: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  mint: { backgroundColor: colors.mintWash },
  green: { backgroundColor: colors.evergreen, borderRadius: radius.xl, padding: space.xl },
  amber: { backgroundColor: colors.amberWash },
  flush: { padding: 0 },
});
