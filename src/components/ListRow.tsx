import { ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useLargeText } from '@/lib/hooks/useLargeText';
import { colors, sizes, space } from '@/theme';

import { AppText } from './AppText';

export interface ListRowProps {
  title: string;
  subtitle?: string;
  /** Text on the right, e.g. "Josue, Wife" or "$75.00". */
  value?: string;
  /** Anything on the right instead of `value` (a Money, a button, a checkbox). */
  right?: ReactNode;
  left?: ReactNode;
  onPress?: () => void;
  showChevron?: boolean;
  /** Draw the divider line above this row (all rows but the first in a card). */
  divider?: boolean;
  accessibilityLabel?: string;
}

/** A row inside a card. Rows after the first get a `divider` line on top. */
export function ListRow({
  title,
  subtitle,
  value,
  right,
  left,
  onPress,
  showChevron,
  divider,
  accessibilityLabel,
}: ListRowProps) {
  // With large text, the value goes under the title instead of squeezing it.
  const large = useLargeText();
  const side = right ?? (value ? <AppText color="inkMuted">{value}</AppText> : null);
  const content = (
    <>
      {left}
      <View style={styles.text}>
        <AppText variant="bodyStrong">{title}</AppText>
        {subtitle ? (
          <AppText variant="caption" color="inkMuted">
            {subtitle}
          </AppText>
        ) : null}
        {large ? side : null}
      </View>
      {large ? null : side}
      {showChevron ? (
        <ChevronRight
          size={sizes.iconSmall}
          color={colors.inkMuted}
          strokeWidth={sizes.iconStroke}
        />
      ) : null}
    </>
  );
  const style = [styles.row, divider && styles.divider];
  if (!onPress) {
    return <View style={style}>{content}</View>;
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? [title, subtitle, value].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => [style, pressed && styles.pressed]}
    >
      {content}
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
