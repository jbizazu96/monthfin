import { ChartNoAxesColumn, House, MessageCircle, User } from 'lucide-react-native';
import { GlassView } from 'expo-glass-effect';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from 'expo-router/js-tabs';

import { tourRef } from '@/features/tour/store';
import { useT } from '@/lib/i18n';
import { colors, fonts, radius, screenPadding, sizes, space } from '@/theme';

import { AppText } from './AppText';
import { Fab } from './Fab';
import { useActivityReadOnly } from './fabHidden';
import { useGlass } from './glass';
import { setBarHeight } from './tabBarSpace';

const ICONS = {
  index: House,
  activity: ChartNoAxesColumn,
  coach: MessageCircle,
  profile: User,
} as const;
const LABELS = {
  index: 'components.tabHome',
  activity: 'components.tabActivity',
  coach: 'components.tabCoach',
  profile: 'components.tabProfile',
} as const;
type TabName = keyof typeof ICONS;

const isTabName = (name: string): name is TabName => name in ICONS;

/** The same soft spring as GlassSwitch: it overshoots a little and settles. */
const SPRING = { damping: 16, stiffness: 190, mass: 0.9 };

interface Props extends BottomTabBarProps {
  onAdd: () => void;
}

/** The pill: glass on iOS 26, see-through white elsewhere. */
function Pill({ glass, children }: { glass: boolean; children: ReactNode }) {
  if (glass) {
    return (
      <GlassView
        glassEffectStyle="regular"
        isInteractive
        colorScheme="light"
        style={[styles.bar, styles.barGlass]}
        accessibilityRole="tablist"
      >
        {children}
      </GlassView>
    );
  }
  return (
    <View style={[styles.bar, styles.barPlain]} accessibilityRole="tablist">
      {children}
    </View>
  );
}

/** Android's keyboard pushes the window up: hide the bar while it is open on Coach. */
function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const show = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
}

/**
 * The light green bubble behind the selected tab: it springs to the tab tapped and stretches
 * a little on the way, like liquid (Josue's request, the same movement as GlassSwitch).
 * Reduce motion makes it jump.
 */
function useBubble(index: number, segment: number) {
  const reduceMotion = useReducedMotion();
  const x = useSharedValue(0);
  const stretch = useSharedValue(1);
  const placed = useRef(false);
  useEffect(() => {
    if (segment === 0 || index < 0) return;
    const target = index * segment;
    if (!placed.current || reduceMotion) {
      x.value = target;
      placed.current = true;
      return;
    }
    x.value = withSpring(target, SPRING);
    stretch.value = withSequence(
      withTiming(1.12, { duration: 110 }),
      withSpring(1, { damping: 10, stiffness: 220 }),
    );
    // Only the tab and the size move it; the shared values are refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, segment, reduceMotion]);
  return useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { scaleX: stretch.value }, { scaleY: 2 - stretch.value }],
  }));
}

/**
 * Home / Activity / Coach / Profile, as a floating see-through pill above the bottom edge
 * (Android; iPhone uses Apple's own tab bar), with the + button above it on every tab except
 * Coach (its question box sits there). A green bubble slides to the selected tab. It floats
 * over the pages, which scroll under it and leave room for it (useTabBarSpace).
 */
export function TabBar({ state, emitter, navigateToTab, onAdd }: Props) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const keyboardOpen = useKeyboardOpen();
  const glass = useGlass();
  const [width, setWidth] = useState(0);
  const tabs = state.routes.filter((route) => isTabName(route.name));
  const current = state.routes[state.index];
  const selected = tabs.findIndex((route) => route.key === current?.key);
  const segment = width > 0 && tabs.length > 0 ? width / tabs.length : 0;
  const bubble = useBubble(selected, segment);
  const onCoach = current?.name === 'coach';
  // No + on Activity's Calendar and Trends (read only; Josue's request).
  const activityReadOnly = useActivityReadOnly();
  const noFab = onCoach || (activityReadOnly && current?.name === 'activity');
  const hidden = onCoach && keyboardOpen;
  useEffect(() => {
    if (hidden) setBarHeight(0);
  }, [hidden]);
  if (hidden) return null;
  return (
    <View
      style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, space.md) }]}
      pointerEvents="box-none"
      onLayout={(event: LayoutChangeEvent) => setBarHeight(event.nativeEvent.layout.height)}
    >
      {noFab ? null : (
        <View ref={tourRef('add')} collapsable={false} style={styles.fab} pointerEvents="box-none">
          <Fab onPress={onAdd} />
        </View>
      )}
      <Pill glass={glass}>
        <View style={styles.row} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {segment > 0 && selected >= 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[styles.bubble, { width: segment }, bubble]}
            />
          ) : null}
          {tabs.map((route) => {
            if (!isTabName(route.name)) return null;
            const focused = route.key === current?.key;
            const Icon = ICONS[route.name];
            const label = t(LABELS[route.name]);
            const color = focused ? colors.evergreen : colors.inkMuted;
            return (
              <Pressable
                key={route.key}
                ref={route.name === 'index' ? undefined : tourRef(route.name)}
                accessibilityRole="tab"
                accessibilityLabel={label}
                accessibilityState={{ selected: focused }}
                onPress={() => {
                  const event = emitter.emit({
                    type: 'tabPress',
                    target: route.key,
                    canPreventDefault: true,
                  });
                  if (!focused && !event.defaultPrevented) navigateToTab(route.key);
                }}
                style={styles.tab}
              >
                <Icon size={sizes.icon} color={color} strokeWidth={sizes.iconStroke} />
                <AppText
                  variant="small"
                  style={[{ color }, focused && styles.labelFocused]}
                  maxFontSizeMultiplier={1.3}
                >
                  {label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </Pill>
    </View>
  );
}

const styles = StyleSheet.create({
  // Floats over the page (absolute); the + button sits in it, above the pill, so its taps
  // land on Android too (taps outside a parent's box are lost there).
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: screenPadding,
    paddingTop: space.sm,
  },
  fab: { alignSelf: 'flex-end', marginBottom: space.md },
  bar: {
    borderRadius: radius.pill,
    padding: space.xs + 2,
    // The bubble's bounce at either end stays inside the pill.
    overflow: 'hidden',
  },
  // See-through white, so the page shows faintly under it. No shadow: under a see-through
  // view Android draws it as a grey block.
  barPlain: {
    backgroundColor: colors.tabBarGlass,
    borderWidth: 1,
    borderColor: colors.border,
  },
  barGlass: {},
  row: { flexDirection: 'row' },
  bubble: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: radius.pill,
    backgroundColor: colors.mintWash,
    borderWidth: 1,
    borderColor: colors.onGreenMuted,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minHeight: sizes.touchTarget + space.sm,
    borderRadius: radius.pill,
  },
  labelFocused: { fontFamily: fonts.semiBold },
});
