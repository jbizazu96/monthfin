import { Pressable, StyleSheet, View } from 'react-native';

import { useLargeText } from '@/lib/hooks/useLargeText';
import { colors, radius, sizes, space } from '@/theme';

import { AppText } from './AppText';

export interface SegmentedControlProps<T extends string> {
  options: { value: T; label: string }[];
  /** null: nothing picked yet (no choice is highlighted). */
  value: T | null;
  onChange: (value: T) => void;
  accessibilityLabel: string;
}

/** Expense / Income / Debt / Savings switcher on a light track. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: SegmentedControlProps<T>) {
  // With large text the choices wrap two to a line instead of being cut short.
  const large = useLargeText();
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={[styles.track, large && styles.wrap]}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={[styles.segment, large && styles.half, selected && styles.selected]}
          >
            <AppText
              variant="label"
              color={selected ? 'ink' : 'inkMuted'}
              numberOfLines={large ? undefined : 1}
            >
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    backgroundColor: colors.track,
    borderRadius: radius.md,
    padding: space.xs,
  },
  wrap: { flexWrap: 'wrap' },
  half: { flexBasis: '45%' },
  segment: {
    flex: 1,
    minHeight: sizes.touchTarget - 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
  },
  selected: {
    backgroundColor: colors.card,
    shadowColor: colors.black,
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
});
