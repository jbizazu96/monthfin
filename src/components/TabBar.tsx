import { ChartNoAxesColumn, House, MessageCircle, User } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from 'expo-router/js-tabs';

import { colors, screenPadding, sizes, space } from '@/theme';

import { AppText } from './AppText';
import { Fab } from './Fab';

const ICONS = {
  index: House,
  activity: ChartNoAxesColumn,
  coach: MessageCircle,
  profile: User,
} as const;
const LABELS = { index: 'Home', activity: 'Activity', coach: 'Coach', profile: 'Profile' } as const;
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
 * Home / Activity / Coach / Profile, with the + button floating above the bar on every tab
 * except Coach (its question box sits there).
 */
export function TabBar({ state, emitter, navigateToTab, onAdd }: Props) {
  const insets = useSafeAreaInsets();
  const keyboardOpen = useKeyboardOpen();
  const onCoach = state.routes[state.index]?.name === 'coach';
  if (onCoach && keyboardOpen) return null;
  return (
    <View>
      {onCoach ? null : (
        <View style={styles.fab} pointerEvents="box-none">
          <Fab onPress={onAdd} />
        </View>
      )}
      <View
        style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space.sm) }]}
        accessibilityRole="tablist"
      >
        {state.routes.map((route, index) => {
          if (!isTabName(route.name)) return null;
          const focused = state.index === index;
          const Icon = ICONS[route.name];
          const label = LABELS[route.name];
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
              style={styles.tab}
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
  fab: { position: 'absolute', right: screenPadding, top: -(sizes.fab + space.lg), zIndex: 1 },
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: space.sm,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minHeight: sizes.touchTarget,
  },
});
