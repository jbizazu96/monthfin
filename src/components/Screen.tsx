import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { colors, screenPadding, space } from '@/theme';

export interface ScreenProps {
  children: ReactNode;
  /** Pinned to the bottom (e.g. the Continue button). Stays above the keyboard. */
  footer?: ReactNode;
  /** Scroll the content (default true). */
  scroll?: boolean;
  tone?: 'linen' | 'green';
  edges?: Edge[];
  contentStyle?: StyleProp<ViewStyle>;
}

/** Page wrapper: safe areas, linen background, 20pt side padding, keyboard handling. */
export function Screen({
  children,
  footer,
  scroll = true,
  tone = 'linen',
  edges = ['top', 'bottom'],
  contentStyle,
}: ScreenProps) {
  const background = tone === 'green' ? colors.evergreen : colors.linen;
  const body = scroll ? (
    <ScrollView
      contentContainerStyle={[styles.content, contentStyle]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.content, styles.fill, contentStyle]}>{children}</View>
  );

  return (
    <SafeAreaView edges={edges} style={[styles.fill, { backgroundColor: background }]}>
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {body}
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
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
