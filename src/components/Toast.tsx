import { router } from 'expo-router';
import { Trophy } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { dismissToast, useCurrentToast } from '@/lib/toast';
import { useT } from '@/lib/i18n';
import { colors, radius, screenPadding, sizes, space } from '@/theme';

import { AppText } from './AppText';

const SHOW_MS = 4500;

/** A small celebration banner at the top ("New win: 7-day streak"). Tap opens Wins. */
export function Toast() {
  const t = useT();
  const toast = useCurrentToast();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => dismissToast(toast.id), SHOW_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!toast) return null;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { top: insets.top + space.sm }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${toast.title}. ${toast.body ?? ''}`}
        accessibilityHint={t('components.opensWins')}
        accessibilityLiveRegion="polite"
        onPress={() => {
          dismissToast(toast.id);
          router.push('/wins');
        }}
        style={styles.toast}
      >
        <View style={styles.icon}>
          <Trophy size={sizes.iconSmall} color={colors.ink} strokeWidth={sizes.iconStroke} />
        </View>
        <View style={styles.text}>
          <AppText variant="bodyStrong" color="white">
            {toast.title}
          </AppText>
          {toast.body ? (
            <AppText variant="caption" color="onGreenMuted">
              {toast.body}
            </AppText>
          ) : null}
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: screenPadding, right: screenPadding },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.evergreen,
    borderRadius: radius.lg,
    padding: space.md,
    minHeight: sizes.touchTarget,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: colors.harvest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2 },
});
