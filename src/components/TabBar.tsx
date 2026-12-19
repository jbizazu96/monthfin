import { ChartNoAxesColumn, House, MessageCircle, User } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';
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
 * Home / Activity / Coach / Profile, as a floating white pill above the bottom edge (the
 * selected tab has a light green pill), with the + button floating above it on every tab
 * except Coach (its question box sits there). The bar keeps its own space, so screens never
 * hide content behind it.
 */
export function TabBar({ state, emitter, navigateToTab, onAdd }: Props) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const keyboardOpen = useKeyboardOpen();
  const onCoach = state.routes[state.index]?.name === 'coach';
  if (onCoach && keyboardOpen) return null;
  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, space.md) }]}>
      {onCoach ? null : (
        <View style={styles.fab} pointerEvents="box-none">
          <Fab onPress={onAdd} />
        </View>
      )}
      <View style={styles.bar} accessibilityRole="tablist">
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
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.linen, paddingHorizontal: screenPadding, paddingTop: space.sm },
  fab: { position: 'absolute', right: screenPadding, top: -(sizes.fab + space.md), zIndex: 1 },
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    padding: space.xs + 2,
    shadowColor: colors.black,
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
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
