import { useNavigation } from 'expo-router';
import type { BottomTabNavigationProp } from 'expo-router/js-tabs';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { colors, screenPadding, space } from '@/theme';

import { ScreenDialogHost } from './DialogHost';
import { useTabBarSpace } from './TabBar';

export interface ScreenProps {
  children: ReactNode;
  /** Pinned to the bottom (e.g. the Continue button). Stays above the keyboard. */
  footer?: ReactNode;
  /** Scroll the content (default true). */
  scroll?: boolean;
  tone?: 'linen' | 'green';
  edges?: Edge[];
  contentStyle?: StyleProp<ViewStyle>;
  /**
   * Show popups (src/lib/dialog) from this screen (default true). Off only for pages shown
   * outside navigation (the crash page), where the root layout's popup is used.
   */
  popups?: boolean;
  /**
   * Tab pages only (Home, Activity, Profile): tapping the tab's button always opens the page
   * at the top, not where it was left. Coming back from a page opened on top keeps the place.
   */
  startOnTop?: boolean;
  /**
   * Tab pages (Home, Activity, Coach, Profile): the tab bar floats over the bottom, so the
   * page scrolls under it and leaves that much room at the end (and under the footer).
   */
  underTabBar?: boolean;
}

/** iOS: whether the keyboard is up (it covers the tab bar, so no room is needed then). */
function useKeyboardUp(enabled: boolean): boolean {
  const [up, setUp] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const show = Keyboard.addListener('keyboardWillShow', () => setUp(true));
    const hide = Keyboard.addListener('keyboardWillHide', () => setUp(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [enabled]);
  return up;
}

/** Page wrapper: safe areas, linen background, 20pt side padding, keyboard handling, popups. */
export function Screen({
  children,
  footer,
  scroll = true,
  tone = 'linen',
  edges = ['top', 'bottom'],
  contentStyle,
  popups = true,
  startOnTop = false,
  underTabBar = false,
}: ScreenProps) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const barSpace = useTabBarSpace();
  const keyboardUp = useKeyboardUp(underTabBar && Platform.OS === 'ios');
  const room = underTabBar && !keyboardUp ? barSpace : 0;
  const background = tone === 'green' ? colors.evergreen : colors.linen;
  const body = scroll ? (
    <ScrollView
      ref={scrollRef}
      contentContainerStyle={[
        styles.content,
        contentStyle,
        room && !footer ? { paddingBottom: space.xxl + room } : null,
      ]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  ) : (
    <View
      style={[
        styles.content,
        styles.fill,
        contentStyle,
        room && !footer ? { paddingBottom: space.xxl + room } : null,
      ]}
    >
      {children}
    </View>
  );

  return (
    <SafeAreaView edges={edges} style={[styles.fill, { backgroundColor: background }]}>
      {/* Popups (src/lib/dialog) open from the screen on top; first, so sheets win over it. */}
      {popups ? <ScreenDialogHost /> : null}
      {startOnTop ? <TopOnTabPress scrollRef={scrollRef} /> : null}
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {body}
        {footer ? (
          <View style={[styles.footer, room ? { paddingBottom: space.md + room } : null]}>
            {footer}
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Scrolls the page to the top each time its tab button is tapped (only inside the tabs). */
function TopOnTabPress({ scrollRef }: { scrollRef: RefObject<ScrollViewInstance | null> }) {
  const navigation = useNavigation<BottomTabNavigationProp<Record<string, undefined>>>();
  useEffect(
    () =>
      navigation.addListener('tabPress', () => {
        // Already on this tab: a quick scroll up. From another tab: jump before it shows.
        scrollRef.current?.scrollTo({ y: 0, animated: navigation.isFocused() });
      }),
    [navigation, scrollRef],
  );
  return null;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: {
    flexGrow: 1,
    paddingHorizontal: screenPadding,
    paddingTop: space.lg,
    paddingBottom: space.xxl,
    gap: space.lg,
  },
  footer: {
    paddingHorizontal: screenPadding,
    paddingTop: space.sm,
    paddingBottom: space.md,
    gap: space.xs,
  },
});
