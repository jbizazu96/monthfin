import { useNavigation } from 'expo-router';
import type { BottomTabNavigationProp } from 'expo-router/js-tabs';
import { useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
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
import { SafeAreaInsetsContext, SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { colors, screenPadding, space } from '@/theme';

import { FloatingFooterContext } from './Button';
import { ScreenDialogHost } from './DialogHost';
import { useTabBarSpace } from './tabBarSpace';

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
  /**
   * A button floating over the bottom right of the page, above the footer (the "Ask Coach"
   * button). The page leaves room for it at the end, so it never covers the last line.
   */
  floating?: ReactNode;
  /**
   * The footer floats over the page instead of taking its own space: the page scrolls under a
   * see-through bar, and its primary button is a little see-through too.
   */
  floatFooter?: boolean;
  /** Drawn behind the top of the page, under the safe area too (Quick add's soft color). */
  backdrop?: ReactNode;
}

/** Room left at the end of a page for its floating button. */
const FLOATING_ROOM = 72;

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
  floating,
  floatFooter = false,
  backdrop,
}: ScreenProps) {
  const [footerHeight, setFooterHeight] = useState(0);
  const overlaid = floatFooter && !!footer;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const barSpace = useTabBarSpace();
  const keyboardUp = useKeyboardUp(underTabBar && Platform.OS === 'ios');
  const room = underTabBar && !keyboardUp ? barSpace : 0;
  // iPhone uses Apple's tab bar: scroll views get its room by themselves, and its height is in
  // the screen's bottom safe area, so a footer (Coach's question box) sits above it that way.
  const appleBar = underTabBar && Platform.OS === 'ios' && !!footer && !keyboardUp;
  // A floating footer: the page runs to the very bottom of the screen, under the button.
  // (Read from the context: the crash page shows outside the safe-area provider.)
  const insets = useContext(SafeAreaInsetsContext);
  const bottomInset = overlaid && edges.includes('bottom') ? (insets?.bottom ?? 0) : 0;
  const safeEdges: Edge[] = bottomInset
    ? edges.filter((edge) => edge !== 'bottom')
    : appleBar && !edges.includes('bottom')
      ? [...edges, 'bottom']
      : edges;
  const endRoom =
    (room && !footer ? room : 0) + (floating ? FLOATING_ROOM : 0) + (overlaid ? footerHeight : 0);
  const background = tone === 'green' ? colors.evergreen : colors.linen;
  const body = scroll ? (
    <ScrollView
      ref={scrollRef}
      contentContainerStyle={[
        styles.content,
        contentStyle,
        endRoom ? { paddingBottom: space.xxl + endRoom } : null,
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
        endRoom ? { paddingBottom: space.xxl + endRoom } : null,
      ]}
    >
      {children}
    </View>
  );

  return (
    <SafeAreaView edges={safeEdges} style={[styles.fill, { backgroundColor: background }]}>
      {backdrop}
      {/* Popups (src/lib/dialog) open from the screen on top; first, so sheets win over it. */}
      {popups ? <ScreenDialogHost /> : null}
      {startOnTop ? <TopOnTabPress scrollRef={scrollRef} /> : null}
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.fill}>
          {body}
          {floating ? (
            <View
              pointerEvents="box-none"
              style={[styles.floating, overlaid ? { bottom: footerHeight + space.sm } : null]}
            >
              {floating}
            </View>
          ) : null}
        </View>
        {footer ? (
          <View
            onLayout={overlaid ? (e) => setFooterHeight(e.nativeEvent.layout.height) : undefined}
            style={[
              styles.footer,
              overlaid && styles.footerOver,
              room ? { paddingBottom: space.md + room } : null,
              bottomInset ? { paddingBottom: space.md + bottomInset } : null,
            ]}
          >
            <FloatingFooterContext.Provider value={overlaid}>
              {footer}
            </FloatingFooterContext.Provider>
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
  floating: { position: 'absolute', right: screenPadding, bottom: space.md },
  footerOver: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  footer: {
    paddingHorizontal: screenPadding,
    paddingTop: space.sm,
    paddingBottom: space.md,
    gap: space.xs,
  },
});
