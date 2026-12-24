import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { AppText } from '@/components';
import type { TextColor } from '@/components/AppText';
import type { ProgressTone } from '@/components/ProgressBar';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { colors, radius, space } from '@/theme';

export interface Impact {
  /** The category, debt or account (or "Money in for December"). */
  title: string;
  /** What it comes to with the typed amount: "$372 left", "$22 over", "$450 of $2,000". */
  value: string;
  valueColor?: TextColor;
  caption: string;
  /** How full the bar is with the typed amount (0-1, more is clamped); no bar when null. */
  share: number | null;
  tone?: ProgressTone;
}

const FILL: Record<ProgressTone, string> = {
  evergreen: colors.evergreen,
  harvest: colors.harvest,
  amber: colors.amberBar,
  overOnGreen: colors.overRed,
  over: colors.overBar,
};

/**
 * The live line under Quick add's amount (Josue's request): what this entry does once it's
 * saved, worked out as each key is typed. Expense: the category's plan this month; Income: the
 * month's money in; Debt: what's left and the share paid off; Savings: the goal or balance.
 */
export function ImpactCard({ impact }: { impact: Impact }) {
  const large = useLargeText();
  const reduceMotion = useReducedMotion();
  const share = impact.share === null ? 0 : Math.min(1, Math.max(0, impact.share));
  const width = useSharedValue(share);
  useEffect(() => {
    width.value = reduceMotion ? share : withTiming(share, { duration: 260 });
    // Only the share moves it; the shared value is a ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [share, reduceMotion]);
  const fill = useAnimatedStyle(() => ({ width: `${width.value * 100}%` }));
  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeIn.duration(220)}
      style={styles.card}
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={`${impact.title}: ${impact.value}. ${impact.caption}`}
    >
      <View style={[styles.top, large && styles.stack]}>
        <AppText
          variant="bodyStrong"
          style={large ? undefined : styles.flex}
          numberOfLines={large ? undefined : 1}
        >
          {impact.title}
        </AppText>
        <AppText variant="bodyStrong" color={impact.valueColor ?? 'ink'}>
          {impact.value}
        </AppText>
      </View>
      {impact.share !== null ? (
        <View style={styles.track}>
          <Animated.View
            style={[styles.fill, { backgroundColor: FILL[impact.tone ?? 'evergreen'] }, fill]}
          />
        </View>
      ) : null}
      <AppText variant="caption" color="inkMuted">
        {impact.caption}
      </AppText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.cardGlass,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    gap: space.sm,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  stack: { flexDirection: 'column', alignItems: 'flex-start', gap: space.xs },
  flex: { flex: 1 },
  track: {
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.track,
    overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: radius.pill },
});
