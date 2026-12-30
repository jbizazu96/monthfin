import { useNavigation } from 'expo-router';
import type { BottomTabNavigationProp } from 'expo-router/js-tabs';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  LayoutAnimation,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type ScrollViewInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaInsetsContext, SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { colors, screenPadding, space } from '@/theme';

import { FloatingFooterContext } from './Button';
import { ScreenDialogHost } from './DialogHost';
import { RevealContext, revealOffset, type RevealApi, type RevealTarget } from './revealMissing';
import { useTabBarSpace } from './tabBarSpace';

export interface ScreenProps {
  children: ReactNode;
  /**
   * Pinned to the bottom (e.g. the Continue button). While the phone's keyboard is up it stays
   * down behind it (Josue's rule), so the box being typed in stays clear; see `footerOverKeyboard`.
   */
  footer?: ReactNode;
  /**
   * The footer is itself the text box (Coach's question box): it rides just above the keyboard
   * instead of staying down behind it.
   */
  footerOverKeyboard?: boolean;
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
   * at the top, not where it was left. (Every page also comes back at the top after Back:
   * see `TopOnReturn`.)
   */
  startOnTop?: boolean;
  /**
   * Home, Activity and Profile (Josue's rule): coming back from a page opened from it (Back, a swipe, closing
   * the MonthFin Pro plans) shows it where the person left it, not at the top. Tapping the tab
   * button still opens it at the top (`startOnTop`).
   */
  keepPlace?: boolean;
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

/** Scrolls the page around it to the top; nothing outside a Screen. See `usePageTop`. */
const PageTopContext = createContext<() => void>(() => {});

/**
 * For a popup that works like a page of its own (the Loan calculator's answer, the MonthFin
 * Pro plans): call it when the popup closes, so the page under it comes back at the top, like
 * going back to any page (Josue's rule). Pickers and amount popups don't: they answer something
 * in place, and the person carries on where they were.
 */
export function usePageTop(): () => void {
  return useContext(PageTopContext);
}

/** Scrolls the page to the top, even on a `keepPlace` page (the first-open tour starts there). */
const JumpTopContext = createContext<() => void>(() => {});

export function useJumpToTop(): () => void {
  return useContext(JumpTopContext);
}

/** Height of a floating footer, for a page with its own scroll view (`scroll={false}`). */
const FooterRoomContext = createContext(0);

/**
 * On a `scroll={false}` page with `floatFooter`: the height of the footer floating over it, so
 * the page's own scroll view can leave that much room at its end (Coach's chat).
 */
export function useFooterRoom(): number {
  return useContext(FooterRoomContext);
}

function dismissKeyboard(): boolean {
  Keyboard.dismiss();
  return false;
}

/** Room left at the end of a page for its floating button. */
const FLOATING_ROOM = 72;
/** Shorter than this, the "keyboard" is only the bar shown with a hardware keyboard. */
const REAL_KEYBOARD_HEIGHT = 150;

/**
 * Both phones: whether a real on-screen keyboard is up (not the short bar shown with a hardware
 * keyboard). iOS says it a moment earlier, Android once it's up.
 */
function useKeyboardShown(enabled: boolean): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) =>
      setShown(e.endCoordinates.height >= REAL_KEYBOARD_HEIGHT),
    );
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () =>
      setShown(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, [enabled]);
  return shown;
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

/**
 * iOS, a page with its own scroll view and a floating footer (Coach): how much the keyboard
 * covers the page, so the footer (the question box) rides just above it, like Messages.
 * Measured on the page itself, since on tab pages it runs under Apple's tab bar.
 */
function useKeyboardLift(
  page: RefObject<ComponentRef<typeof View> | null>,
  enabled: boolean,
): number {
  const [lift, setLift] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const move = (duration: number, next: number) => {
      LayoutAnimation.configureNext({
        duration: duration || 250,
        update: { type: LayoutAnimation.Types.keyboard },
      });
      setLift(next);
    };
    const show = Keyboard.addListener('keyboardWillShow', (e) => {
      page.current?.measureInWindow((_x, y, _width, height) => {
        move(e.duration, Math.max(0, y + height - e.endCoordinates.screenY));
      });
    });
    const hide = Keyboard.addListener('keyboardWillHide', (e) => move(e.duration, 0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [enabled, page]);
  return lift;
}

/** Page wrapper: safe areas, linen background, 20pt side padding, keyboard handling, popups. */
export function Screen({
  children,
  footer,
  footerOverKeyboard = false,
  scroll = true,
  tone = 'linen',
  edges = ['top', 'bottom'],
  contentStyle,
  popups = true,
  startOnTop = false,
  keepPlace = false,
  underTabBar = false,
  floating,
  floatFooter = false,
  backdrop,
}: ScreenProps) {
  const [measuredFooter, setFooterHeight] = useState(0);
  // While the keyboard is up, the footer (Save, Continue...) and the floating button stay down
  // behind it instead of riding up over the page (Josue's rule): the box being typed in stays
  // clear. Coach's question box is the exception, it is the box being typed in.
  const keyboardShown = useKeyboardShown(!footerOverKeyboard && (!!footer || !!floating));
  const footerAway = keyboardShown && !!footer && !footerOverKeyboard;
  const footerHeight = footerAway ? 0 : measuredFooter;
  const overlaid = floatFooter && !!footer;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const toTop = useCallback(() => scrollRef.current?.scrollTo({ y: 0, animated: false }), []);
  const barSpace = useTabBarSpace();
  const keyboardUp = useKeyboardUp(underTabBar && Platform.OS === 'ios');
  // Coach's question box: lifted by hand above the keyboard (the padding below didn't move a
  // footer floating over a page that runs under Apple's tab bar).
  const pageRef = useRef<ComponentRef<typeof View>>(null);
  const liftByHand = Platform.OS === 'ios' && !!footer && !scroll && footerOverKeyboard;
  const lift = useKeyboardLift(pageRef, liftByHand);
  const room = underTabBar && !keyboardUp ? barSpace : 0;
  // iPhone uses Apple's tab bar: scroll views get its room by themselves, and its height is in
  // the screen's bottom safe area, so a footer (Coach's question box) sits above it that way.
  const appleBar = underTabBar && Platform.OS === 'ios' && !!footer && !keyboardUp;
  // A floating footer: the page runs to the very bottom of the screen, under the button.
  // (Read from the context: the crash page shows outside the safe-area provider.)
  const insets = useContext(SafeAreaInsetsContext);
  // On iPhone tab pages that bottom area holds Apple's tab bar: the page runs under it too.
  const bottomInset =
    overlaid && (edges.includes('bottom') || appleBar) ? (insets?.bottom ?? 0) : 0;
  // iPhone tab pages: Apple's tab bar shrinks while scrolling only for a scroll view it finds
  // by following each view's first child, so a backdrop (Activity's wash) can't come first.
  // It goes inside the scroll view instead, which then runs under the status bar.
  const backdropInScroll = Platform.OS === 'ios' && underTabBar && scroll && !!backdrop;
  const topInset = backdropInScroll && edges.includes('top') ? (insets?.top ?? 0) : 0;
  const baseEdges: Edge[] = backdropInScroll ? edges.filter((edge) => edge !== 'top') : edges;
  const safeEdges: Edge[] = bottomInset
    ? baseEdges.filter((edge) => edge !== 'bottom')
    : appleBar && !baseEdges.includes('bottom')
      ? [...baseEdges, 'bottom']
      : baseEdges;
  const topPadding = topInset
    ? {
        paddingTop:
          ((StyleSheet.flatten(contentStyle)?.paddingTop as number | undefined) ?? space.lg) +
          topInset,
      }
    : null;
  const endRoom =
    (room && !footer ? room : 0) + (floating ? FLOATING_ROOM : 0) + (overlaid ? footerHeight : 0);
  // A page with its own scroll view runs under a floating footer and leaves the room itself.
  const viewRoom = endRoom - (overlaid ? footerHeight : 0);
  const background = tone === 'green' ? colors.evergreen : colors.linen;
  const reveal = useReveal(scrollRef, overlaid ? footerHeight : 0);
  // Every page (Josue's rule): the keyboard never hides the box being typed in.
  const revealFocused = reveal.api.revealFocused;
  useEffect(() => {
    if (!scroll) return;
    const shown = Keyboard.addListener('keyboardDidShow', revealFocused);
    return () => shown.remove();
  }, [scroll, revealFocused]);
  // Once the keyboard is gone (scrolled or swiped away), let go of the box too. On iPhone a box
  // left active without its keyboard brought the keyboard back at the next tap anywhere
  // (Quick add's note; Josue's report). Only after a real on-screen keyboard: with a hardware
  // keyboard (the simulator, an iPad keyboard) iOS shows at most a short bar and still says
  // "hidden", and letting go there meant nothing could be typed (keys went to the dev menu).
  useEffect(() => {
    let tall = false;
    const shown = Keyboard.addListener('keyboardDidShow', (e) => {
      tall = e.endCoordinates.height >= REAL_KEYBOARD_HEIGHT;
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () => {
      if (tall) TextInput.State.currentlyFocusedInput()?.blur();
      tall = false;
    });
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  const body = scroll ? (
    <ScrollView
      ref={scrollRef}
      onScroll={reveal.onScroll}
      onLayout={reveal.onLayout}
      scrollEventThrottle={64}
      contentContainerStyle={[
        styles.content,
        contentStyle,
        topPadding,
        endRoom ? { paddingBottom: space.xxl + endRoom } : null,
      ]}
      keyboardShouldPersistTaps="handled"
      // Scrolling closes the phone's keyboard (both phones), so the main button under it shows.
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
    >
      {backdropInScroll ? backdrop : null}
      {children}
    </ScrollView>
  ) : (
    <View
      // A tap anywhere that nothing else takes (Coach's title, empty space) closes the keyboard.
      // Returns false, so the tap still goes where it would have.
      onStartShouldSetResponder={dismissKeyboard}
      style={[
        styles.content,
        styles.fill,
        contentStyle,
        viewRoom ? { paddingBottom: space.xxl + viewRoom } : null,
      ]}
    >
      <FooterRoomContext.Provider value={overlaid ? footerHeight + lift : 0}>
        {children}
      </FooterRoomContext.Provider>
    </View>
  );

  return (
    <RevealContext.Provider value={scroll ? reveal.api : null}>
      <PageTopContext.Provider value={keepPlace ? stayPut : toTop}>
        <JumpTopContext.Provider value={toTop}>
          <SafeAreaView edges={safeEdges} style={[styles.fill, { backgroundColor: background }]}>
            {backdropInScroll ? null : backdrop}
            {/* Popups (src/lib/dialog) open from the screen on top; first, so sheets win over it. */}
            {popups ? <ScreenDialogHost /> : null}
            {startOnTop ? <TopOnTabPress scrollRef={scrollRef} /> : null}
            {/* Pages outside navigation (the crash page, popups off) have no Back to come back by. */}
            {scroll && popups && !keepPlace ? <TopOnReturn scrollRef={scrollRef} /> : null}
            <KeyboardAvoidingView
              style={styles.fill}
              behavior={Platform.OS === 'ios' && !liftByHand ? 'padding' : undefined}
            >
              <View
                ref={pageRef}
                style={[styles.fill, lift && !overlaid ? { paddingBottom: lift } : null]}
              >
                <View style={styles.fill}>
                  {body}
                  {floating && !keyboardShown ? (
                    <View
                      pointerEvents="box-none"
                      style={[
                        styles.floating,
                        overlaid ? { bottom: footerHeight + space.sm } : null,
                      ]}
                    >
                      {floating}
                    </View>
                  ) : null}
                </View>
                {footer ? (
                  <View
                    onLayout={
                      overlaid ? (e) => setFooterHeight(e.nativeEvent.layout.height) : undefined
                    }
                    style={[
                      styles.footer,
                      overlaid && styles.footerOver,
                      room ? { paddingBottom: space.md + room } : null,
                      bottomInset ? { paddingBottom: space.md + bottomInset } : null,
                      lift && overlaid ? { bottom: lift } : null,
                      footerAway ? styles.away : null,
                    ]}
                  >
                    <FloatingFooterContext.Provider value={overlaid}>
                      {footer}
                    </FloatingFooterContext.Provider>
                  </View>
                ) : null}
              </View>
            </KeyboardAvoidingView>
          </SafeAreaView>
        </JumpTopContext.Provider>
      </PageTopContext.Provider>
    </RevealContext.Provider>
  );
}

/** Space left above a field brought into view, so its title shows too (even with large text). */
const REVEAL_MARGIN = space.xxl * 3;

/**
 * Save with something missing scrolls to it (Josue's rule, every page): fields register (see
 * revealMissing.ts), and a request measures the missing ones a moment later (after the tap has
 * set the errors) and scrolls to the highest, unless it's already in view.
 */
function useReveal(scrollRef: RefObject<ScrollViewInstance | null>, coveredBottom: number) {
  const targets = useRef(new Set<RevealTarget>());
  const scrollY = useRef(0);
  const height = useRef(0);
  const covered = useRef(coveredBottom);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => (focusTimer.current ? clearTimeout(focusTimer.current) : undefined), []);
  useEffect(() => {
    covered.current = coveredBottom;
  }, [coveredBottom]);
  useEffect(() => () => (timer.current ? clearTimeout(timer.current) : undefined), []);

  const api = useMemo<RevealApi>(() => {
    const look = () => {
      timer.current = null;
      const scroller = scrollRef.current;
      const inner = scroller?.getInnerViewRef?.();
      if (!scroller || !inner) return;
      const missing = [...targets.current].filter((t) => t.missing() && t.ref.current);
      if (missing.length === 0) return;
      const found: { y: number; height: number }[] = [];
      let left = missing.length;
      const done = () => {
        left -= 1;
        if (left > 0 || found.length === 0) return;
        const first = found.reduce((a, b) => (b.y < a.y ? b : a));
        const y = revealOffset(
          first,
          { scrollY: scrollY.current, height: height.current, coveredBottom: covered.current },
          REVEAL_MARGIN,
        );
        if (y !== null) scroller.scrollTo({ y, animated: true });
      };
      for (const target of missing) {
        target.ref.current?.measureLayout(
          inner,
          (_x, y, _w, h) => {
            found.push({ y, height: h });
            done();
          },
          done,
        );
      }
    };
    // The box being typed in: once the keyboard is up, scroll it into the part of the page the
    // keyboard (and a floating footer) leaves, with a little room under it.
    const showFocused = () => {
      const scroller = scrollRef.current;
      const input = TextInput.State.currentlyFocusedInput();
      const keyboard = Keyboard.metrics();
      if (!scroller || !input || !keyboard) return;
      scroller.measureInWindow((_sx, top, _sw, h) => {
        const bottom = Math.min(top + h - covered.current, keyboard.screenY) - space.lg;
        input.measureInWindow((_x, y, _w, inputHeight) => {
          let move = 0;
          if (y + inputHeight > bottom) move = y + inputHeight - bottom;
          else if (y < top + space.lg) move = y - top - space.lg;
          if (move !== 0) {
            scroller.scrollTo({ y: Math.max(0, scrollY.current + move), animated: true });
          }
        });
      });
    };
    return {
      revealFocused: () => {
        // After the keyboard and the page have settled (switching boxes, or a box tapped while
        // the keyboard is already up).
        if (focusTimer.current) clearTimeout(focusTimer.current);
        focusTimer.current = setTimeout(showFocused, 350);
      },
      register: (target) => {
        targets.current.add(target);
        return () => targets.current.delete(target);
      },
      request: () => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(look, 60);
      },
    };
  }, [scrollRef]);

  return {
    api,
    onScroll: (e: { nativeEvent: { contentOffset: { y: number } } }) => {
      scrollY.current = e.nativeEvent.contentOffset.y;
    },
    onLayout: (e: { nativeEvent: { layout: { height: number } } }) => {
      height.current = e.nativeEvent.layout.height;
    },
  };
}

/** What `usePageTop` gives on a `keepPlace` page: nothing moves. */
const stayPut = () => undefined;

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

/**
 * Josue's rule: going back to a page always shows it from the top, so Back (at the top) is
 * right there without scrolling up. The page goes back to the top as soon as the next page has
 * fully covered it (`transitionEnd` with `closing`, on this page or on a group it is in, like the
 * tabs), so nothing jumps on screen; and again whenever it is shown again (`focus`), for pages
 * that stay visible under a popup page (Quick add) or another tab.
 */
function TopOnReturn({ scrollRef }: { scrollRef: RefObject<ScrollViewInstance | null> }) {
  const navigation = useNavigation() as unknown as ListenableNavigation;
  useEffect(() => {
    const top = () => scrollRef.current?.scrollTo({ y: 0, animated: false });
    const offs: (() => void)[] = [];
    // This page and every group around it (a tab page sits inside the tabs).
    for (let nav: ListenableNavigation | undefined = navigation; nav; nav = nav.getParent()) {
      offs.push(
        nav.addListener('transitionEnd', (event) => {
          if (event.data?.closing) top();
        }),
      );
    }
    offs.push(navigation.addListener('focus', top));
    return () => offs.forEach((off) => off());
  }, [navigation, scrollRef]);
  return null;
}

/** Just what `TopOnReturn` uses of a navigation object (stack events aren't in the base type). */
interface ListenableNavigation {
  addListener(
    type: 'transitionEnd' | 'focus',
    callback: (event: { data?: { closing?: boolean } }) => void,
  ): () => void;
  getParent(): ListenableNavigation | undefined;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  /** The footer while the keyboard is up: down behind it, out of the way. */
  away: { display: 'none' },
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
