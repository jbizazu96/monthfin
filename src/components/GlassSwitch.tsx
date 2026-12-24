import { GlassView } from 'expo-glass-effect';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { useLargeText } from '@/lib/hooks/useLargeText';
import { colors, radius, sizes, space } from '@/theme';

import { AppText } from './AppText';
import { SegmentedControl, type SegmentedControlProps } from './SegmentedControl';
import { useGlass } from './glass';

/** Room around the bubble inside the track. */
const INSET = space.xs;
/** A soft spring: it overshoots a little and settles, like the tab bar's bubble. */
const SPRING = { damping: 16, stiffness: 190, mass: 0.9 };

/**
 * A switch between a page's views (Activity: This month, Calendar, Trends) in a glass pill:
 * Apple's Liquid Glass on iOS 26, a see-through white elsewhere. A green bubble slides to the
 * choice with a spring and stretches a little on the way, like liquid (Josue's request).
 * With Reduce motion it jumps; with large text it is the plain SegmentedControl, which wraps.
 */
export function GlassSwitch<T extends string>(props: SegmentedControlProps<T>) {
  const { options, value, onChange, accessibilityLabel } = props;
  const large = useLargeText();
  const glass = useGlass();
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  // -1: nothing picked yet (the Loan calculator's length), so no bubble.
  const index = options.findIndex((o) => o.value === value);
  const segment = width > 0 ? (width - INSET * 2) / options.length : 0;

  const x = useSharedValue(0);
  const stretch = useSharedValue(1);
  const placed = useRef(false);
  useEffect(() => {
    if (segment === 0 || index < 0) {
      placed.current = false;
      return;
    }
    const target = index * segment;
    if (!placed.current || reduceMotion) {
      // First draw, a first pick (or Reduce motion): straight to the choice, no slide.
      x.value = target;
      placed.current = true;
      return;
    }
    x.value = withSpring(target, SPRING);
    // Wider while it moves, then back: the "liquid" feel.
    stretch.value = withSequence(
      withTiming(1.12, { duration: 110 }),
      withSpring(1, { damping: 10, stiffness: 220 }),
    );
    // Only the choice and the size move it; the shared values are refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, segment, reduceMotion]);

  const bubble = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { scaleX: stretch.value }, { scaleY: 2 - stretch.value }],
  }));

  if (large) return <SegmentedControl {...props} />;

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const items = (
    <>
      {segment > 0 && index >= 0 ? (
        <Animated.View pointerEvents="none" style={[styles.bubble, { width: segment }, bubble]} />
      ) : null}
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={styles.segment}
          >
            <AppText
              variant={selected ? 'bodyStrong' : 'label'}
              color={selected ? 'evergreen' : 'inkMuted'}
              numberOfLines={1}
              // Five short choices (a loan's length) on a narrow phone: shrink a little, never cut.
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </>
  );

  return glass ? (
    <GlassView
      glassEffectStyle="regular"
      isInteractive
      colorScheme="light"
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      onLayout={onLayout}
      style={[styles.track, styles.glassTrack]}
    >
      {items}
    </GlassView>
  ) : (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      onLayout={onLayout}
      style={[styles.track, styles.plainTrack]}
    >
      {items}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    borderRadius: radius.pill,
    padding: INSET,
  },
  glassTrack: { overflow: 'hidden' },
  plainTrack: {
    // The bounce at either end stays inside the pill.
    overflow: 'hidden',
    backgroundColor: colors.cardGlass,
    borderWidth: 1,
    borderColor: colors.border,
  },
  bubble: {
    position: 'absolute',
    top: INSET,
    bottom: INSET,
    left: INSET,
    borderRadius: radius.pill,
    backgroundColor: colors.mintWash,
    borderWidth: 1,
    borderColor: colors.onGreenMuted,
  },
  segment: {
    flex: 1,
    minHeight: sizes.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.sm,
  },
});
