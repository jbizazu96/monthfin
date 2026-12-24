import { Check, Flame } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn, useReducedMotion } from 'react-native-reanimated';

import { AppText } from '@/components';
import { useT } from '@/lib/i18n';
import { colors, radius, sizes, space } from '@/theme';

/**
 * Takes Save's place for a moment after saving (Josue's request): a green "Saved" with a check
 * mark and, from 2 days in a row, the logging streak, before Quick add closes.
 */
export function SavedBadge({ streak }: { streak: number }) {
  const t = useT();
  const reduceMotion = useReducedMotion();
  return (
    <View style={styles.wrap} accessibilityLiveRegion="polite">
      <Animated.View
        entering={reduceMotion ? undefined : ZoomIn.springify().damping(14)}
        style={styles.saved}
        accessible
        accessibilityLabel={t('add.savedDone')}
      >
        <Check size={sizes.icon} color={colors.white} strokeWidth={2.5} />
        <AppText variant="bodyStrong" color="white">
          {t('add.savedDone')}
        </AppText>
      </Animated.View>
      {streak >= 2 ? (
        <Animated.View
          entering={reduceMotion ? undefined : FadeInDown.delay(160).springify()}
          style={styles.streak}
        >
          <Flame size={sizes.iconSmall} color={colors.amberInk} strokeWidth={sizes.iconStroke} />
          <AppText variant="label" color="amberInk">
            {t('add.streakTag', { count: streak })}
          </AppText>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.sm },
  saved: {
    alignSelf: 'stretch',
    minHeight: sizes.buttonHeight,
    borderRadius: radius.button,
    backgroundColor: colors.evergreen,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  streak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.amberWash,
  },
});
