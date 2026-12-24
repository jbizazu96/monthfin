import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radius, sizes, space } from '@/theme';

import { AppText } from './AppText';

export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress: () => void;
  /** 'pill' for small choices (Weekly / Biweekly), 'tile' for big choices (Food, Eating out). */
  shape?: 'pill' | 'tile';
  icon?: ReactNode;
  subtitle?: string;
  accessibilityLabel?: string;
}

export function Chip({
  label,
  selected,
  onPress,
  shape = 'pill',
  icon,
  subtitle,
  accessibilityLabel,
}: ChipProps) {
  const isTile = shape === 'tile';
  return (
    <Pressable
      accessibilityRole={isTile ? 'radio' : 'button'}
      accessibilityLabel={accessibilityLabel ?? (subtitle ? `${label}, ${subtitle}` : label)}
      accessibilityState={{ selected: !!selected, checked: isTile ? !!selected : undefined }}
      onPress={onPress}
      hitSlop={isTile ? undefined : 6}
      style={({ pressed }) => [
        isTile ? styles.tile : styles.pill,
        !isTile && icon ? styles.pillIcon : null,
        selected && (isTile ? styles.tileSelected : styles.pillSelected),
        pressed && styles.pressed,
      ]}
    >
      {icon ? <View>{icon}</View> : null}
      <View style={isTile ? styles.tileText : undefined}>
        <AppText
          variant={isTile ? 'bodyStrong' : 'label'}
          color={selected && !isTile ? 'white' : 'ink'}
          align={isTile && !subtitle && !icon ? 'center' : undefined}
        >
          {label}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" color="inkMuted">
            {subtitle}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: 32,
    paddingHorizontal: space.md,
    paddingVertical: space.xs + 2,
    borderRadius: radius.pill,
    backgroundColor: colors.track,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillSelected: { backgroundColor: colors.evergreen },
  // A pill with an icon: the icon sits before the words.
  pillIcon: { flexDirection: 'row', gap: space.xs },
  tile: {
    minHeight: sizes.touchTarget + 12,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    gap: space.sm,
    justifyContent: 'center',
  },
  tileSelected: {
    backgroundColor: colors.mintWash,
    borderColor: colors.evergreen,
    borderWidth: 1.5,
  },
  tileText: { gap: 2 },
  pressed: { opacity: 0.8 },
});
