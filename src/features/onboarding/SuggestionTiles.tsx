import { Ban, Plus } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { AppText, Checkbox } from '@/components';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { colors, radius, sizes, space } from '@/theme';
import { useRevealWhenMissing } from '@/components/revealMissing';

export interface SuggestionTile {
  key: string;
  label: string;
  /** Read by screen readers, e.g. "Add Car loan". */
  accessibilityLabel: string;
  icon: ReactNode;
  onPress: () => void;
}

const GAP = space.sm;

/**
 * One-tap starters on the onboarding Debts and Goals steps: square tiles with an icon and a
 * name, 3 a row (2 with large text, where they grow taller so names never get cut).
 */
export function SuggestionTiles({
  tiles,
  missing = false,
}: {
  tiles: SuggestionTile[];
  /** Outline each tile in red: Continue was tapped without an answer. */
  missing?: boolean;
}) {
  const largeText = useLargeText();
  const [width, setWidth] = useState(0);
  const columns = largeText ? 2 : 3;
  const size = width > 0 ? (width - GAP * (columns - 1)) / columns : 0;
  const revealRef = useRevealWhenMissing(missing);

  return (
    <View
      ref={revealRef}
      style={styles.grid}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
    >
      {size > 0
        ? tiles.map((tile) => (
            <Pressable
              key={tile.key}
              accessibilityRole="button"
              accessibilityLabel={tile.accessibilityLabel}
              onPress={tile.onPress}
              style={({ pressed }) => [
                styles.tile,
                { width: size, minHeight: size },
                missing && styles.missing,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.plus}>
                <Plus size={14} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
              </View>
              {tile.icon}
              <AppText variant="label" align="center">
                {tile.label}
              </AppText>
            </Pressable>
          ))
        : null}
    </View>
  );
}

/**
 * The "nothing to add" answer on a step that needs one ("I have no debts"): a full-width box
 * with a checkbox, outlined in red (like each idea) when Continue was tapped without an answer.
 */
export function NoneChoice({
  label,
  checked,
  missing = false,
  onToggle,
}: {
  label: string;
  checked: boolean;
  missing?: boolean;
  onToggle: () => void;
}) {
  const revealRef = useRevealWhenMissing(missing);
  return (
    <Pressable
      ref={revealRef}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      onPress={onToggle}
      style={({ pressed }) => [
        styles.none,
        checked && styles.noneSelected,
        missing && styles.missing,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.noneIcon}>
        <Ban size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
      </View>
      <AppText variant="bodyStrong" style={styles.noneText}>
        {label}
      </AppText>
      <Checkbox checked={checked} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    padding: space.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  plus: { position: 'absolute', top: space.sm, right: space.sm },
  pressed: { backgroundColor: colors.mintWash },
  missing: { borderColor: colors.overBar, borderWidth: sizes.errorBorder },
  none: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 64,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  noneSelected: {
    backgroundColor: colors.mintWash,
    borderColor: colors.evergreen,
    borderWidth: 1.5,
  },
  noneIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: colors.mintWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noneText: { flex: 1 },
});
