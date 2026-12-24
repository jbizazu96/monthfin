import { ChartNoAxesColumn, House, MessageCircle, User } from 'lucide-react-native';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from 'expo-router/js-tabs';

import { useT } from '@/lib/i18n';
import { colors, radius, screenPadding, sizes, space } from '@/theme';

import { AppText } from './AppText';
import { Fab } from './Fab';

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

interface Props extends BottomTabBarProps {
  onAdd: () => void;
}

// The bar floats over the tab pages, which scroll under it (so iOS's glass has something to
// show). Its height (with the + button) is shared here, so pages leave that much room at
// the bottom: useTabBarSpace().
let barHeight = 0;
const listeners = new Set<() => void>();
function setBarHeight(height: number) {
  const rounded = Math.round(height);
  if (rounded === barHeight) return;
  barHeight = rounded;
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The room the floating tab bar takes at the bottom of a tab page (0 outside the tabs). */
export function useTabBarSpace(): number {
  return useSyncExternalStore(subscribe, () => barHeight);
}

/** iOS 26's Liquid Glass, unless "Reduce Transparency" is on (then the white pill). */
export function useGlass(): boolean {
  const available = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    if (!available) return;
    AccessibilityInfo.isReduceTransparencyEnabled().then(setReduce, () => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduce);
    return () => sub.remove();
  }, [available]);
  return available && !reduce;
}

/** The pill: glass on iOS 26, white elsewhere. */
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
    <View style={[styles.bar, styles.barWhite]} accessibilityRole="tablist">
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
 * Home / Activity / Coach / Profile, as a floating pill above the bottom edge (glass on
 * iOS 26, white elsewhere; the selected tab has a light green pill), with the + button above
 * it on every tab except Coach (its question box sits there). It floats over the pages, which
 * scroll under it and leave room for it at the bottom (useTabBarSpace).
 */
export function TabBar({ state, emitter, navigateToTab, onAdd }: Props) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const keyboardOpen = useKeyboardOpen();
  const glass = useGlass();
  const onCoach = state.routes[state.index]?.name === 'coach';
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
      {onCoach ? null : (
        <View style={styles.fab} pointerEvents="box-none">
          <Fab onPress={onAdd} />
        </View>
      )}
      <Pill glass={glass}>
        {state.routes.map((route, index) => {
          if (!isTabName(route.name)) return null;
          const focused = state.index === index;
          const Icon = ICONS[route.name];
          const label = t(LABELS[route.name]);
          const color = focused ? colors.evergreen : colors.inkMuted;
          return (
            <Pressable
              key={route.key}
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
              style={[styles.tab, focused && styles.tabFocused]}
            >
              <Icon size={sizes.icon} color={color} strokeWidth={sizes.iconStroke} />
              <AppText variant="small" style={{ color }} maxFontSizeMultiplier={1.3}>
                {label}
              </AppText>
            </Pressable>
          );
        })}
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
    flexDirection: 'row',
    borderRadius: radius.pill,
    padding: space.xs + 2,
  },
  barWhite: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.black,
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  barGlass: { overflow: 'hidden' },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minHeight: sizes.touchTarget + space.sm,
    borderRadius: radius.pill,
  },
  tabFocused: { backgroundColor: colors.mintWash },
});
