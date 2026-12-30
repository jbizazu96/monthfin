import { LayoutGrid } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { AppText, CategoryIcon, MissingBox } from '@/components';
import type { CategoryIconProps } from '@/components/CategoryIcon';
import { tapHaptic } from '@/lib/haptics';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { colors, radius, screenPadding, sizes, space } from '@/theme';

export interface PickTile {
  id: string;
  label: string;
  /** A second line, e.g. "$11,892 left" on a debt. */
  subtitle?: string;
  icon: CategoryIconProps;
}

interface Props {
  tiles: PickTile[];
  selectedId: string | undefined;
  onPick: (id: string) => void;
  /** The last tile: "More" (opens the full list, or shows every savings account). */
  more?: { label: string; accessibilityLabel: string; onPress: () => void };
  /** Outlined in red: Save was tapped before anything was picked. */
  missing?: boolean;
  accessibilityLabel: string;
}

/**
 * Quick add's choices as round colored icons with their names (Josue's request): categories
 * for Expense and Income, debts and savings accounts for Debt and Savings. Nothing is picked
 * for the person; the one tapped gets the light green bubble and a small pop.
 */
export function PickTiles({ tiles, selectedId, onPick, more, missing, accessibilityLabel }: Props) {
  const large = useLargeText();
  // One row that scrolls sideways (the next tile peeks out), so the note below stays in view.
  // With large text, a grid of three a row, which wraps.
  const width = large ? styles.third : styles.fixed;
  const rowRef = useRef<ScrollViewInstance>(null);
  const index = tiles.findIndex((tile) => tile.id === selectedId);
  useEffect(() => {
    // A category picked from "More" takes the last place: bring it into view.
    if (index >= 4) rowRef.current?.scrollToEnd({ animated: true });
  }, [index]);
  const content = (
    <View
      style={large ? styles.grid : styles.row}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
    >
      {tiles.map((tile) => (
        <View key={tile.id} style={width}>
          <Tile
            tile={tile}
            selected={tile.id === selectedId}
            large={large}
            onPress={() => onPick(tile.id)}
          />
        </View>
      ))}
      {more ? (
        <View style={width}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={more.accessibilityLabel}
            onPress={more.onPress}
            style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
          >
            <View style={styles.moreIcon}>
              <LayoutGrid
                size={sizes.icon}
                color={colors.inkMuted}
                strokeWidth={sizes.iconStroke}
              />
            </View>
            <AppText variant="caption" color="inkMuted" align="center">
              {more.label}
            </AppText>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
  return (
    // The red outline sits inside the list (no negative margin), so its top and sides aren't
    // cut off by the scrolling page around it. While it shows, the row stays inside it.
    <MissingBox missing={!!missing} style={styles.box}>
      {large ? (
        content
      ) : (
        <ScrollView
          ref={rowRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          style={missing ? styles.scrollerInside : styles.scroller}
          contentContainerStyle={missing ? undefined : styles.scrollerContent}
        >
          {content}
        </ScrollView>
      )}
    </MissingBox>
  );
}

function Tile({
  tile,
  selected,
  large,
  onPress,
}: {
  tile: PickTile;
  selected: boolean;
  large: boolean;
  onPress: () => void;
}) {
  const oneWord = !tile.label.trim().includes(' ');
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const wasSelected = useRef(selected);
  useEffect(() => {
    if (selected && !wasSelected.current && !reduceMotion) {
      scale.value = withSequence(
        withTiming(1.12, { duration: 90 }),
        withSpring(1, { damping: 9, stiffness: 240 }),
      );
    }
    wasSelected.current = selected;
    // Only a new pick moves it; the shared value is a ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, reduceMotion]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={tile.subtitle ? `${tile.label}, ${tile.subtitle}` : tile.label}
      accessibilityState={{ selected, checked: selected }}
      onPressIn={tapHaptic}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, selected && styles.selected, pressed && styles.pressed]}
    >
      <Animated.View style={pop}>
        <CategoryIcon {...tile.icon} size="large" />
      </Animated.View>
      <AppText
        variant={selected ? 'label' : 'caption'}
        color={selected ? 'evergreen' : 'ink'}
        align="center"
        // One long word ("Restaurants") shrinks a little; it would break in the middle otherwise.
        numberOfLines={large ? undefined : oneWord ? 1 : 2}
        adjustsFontSizeToFit={!large && oneWord}
        minimumFontScale={0.8}
      >
        {tile.label}
      </AppText>
      {tile.subtitle ? (
        <AppText
          variant="caption"
          color="inkMuted"
          align="center"
          numberOfLines={large ? undefined : 1}
        >
          {tile.subtitle}
        </AppText>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -space.xs / 2 },
  row: { flexDirection: 'row' },
  // A bit narrower than a quarter of the screen, so the fifth tile shows the row scrolls.
  fixed: { width: 84, padding: space.xs / 2 },
  // Runs to the screen's edges (Quick add's middle list does too), so tiles slide out at the side.
  box: { margin: 0 },
  // The box's padding and border are added back, so the row still reaches the screen's edges.
  scroller: { marginHorizontal: -(screenPadding + space.xs + sizes.errorBorder) },
  scrollerInside: { marginHorizontal: 0 },
  scrollerContent: { paddingHorizontal: screenPadding - space.xs / 2 },
  third: { width: '33.33%', padding: space.xs / 2 },
  tile: {
    alignItems: 'center',
    gap: space.xs,
    paddingVertical: space.sm,
    paddingHorizontal: space.xs,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.transparent,
    minHeight: sizes.touchTarget,
  },
  selected: { backgroundColor: colors.mintWash, borderColor: colors.onGreenMuted },
  pressed: { opacity: 0.7 },
  moreIcon: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    backgroundColor: colors.track,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
