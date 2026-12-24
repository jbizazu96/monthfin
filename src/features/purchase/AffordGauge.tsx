import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { AppText } from '@/components';
import { useT } from '@/lib/i18n';
import type { AffordLevel } from '@/lib/money';
import { colors } from '@/theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);

const WIDTH = 220;
const STROKE = 16;
const R = (WIDTH - STROKE) / 2;
const HEIGHT = R + STROKE;
const LENGTH = Math.PI * R;
/** A half circle, left to right over the top. */
const ARC = `M ${STROKE / 2} ${R + STROKE / 2} A ${R} ${R} 0 0 1 ${WIDTH - STROKE / 2} ${R + STROKE / 2}`;

/** The arc's color for each verdict: light green, harvest, amber (tight is never red). */
const FILL: Record<AffordLevel, string> = {
  comfortable: colors.onGreenMuted,
  doable: colors.harvest,
  tight: colors.amberBar,
};

/**
 * "Can we afford it?": a half-circle gauge of how much of the usual money left the purchase
 * takes each month, with the percent in the middle. It sweeps in (Reduce motion: already there).
 */
export function AffordGauge({ share, level }: { share: number; level: AffordLevel }) {
  const t = useT();
  const reduceMotion = useReducedMotion();
  // Nothing usually left over makes the share endless: the arc is full and says 100%+.
  const over = !Number.isFinite(share) || share > 1;
  const target = over ? 1 : Math.max(0, share);
  const filled = useSharedValue(reduceMotion ? target : 0);
  useEffect(() => {
    filled.value = reduceMotion ? target : withTiming(target, { duration: 800 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, reduceMotion]);
  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: LENGTH * (1 - filled.value),
  }));
  return (
    <View style={styles.wrap} importantForAccessibility="no-hide-descendants">
      <Svg width={WIDTH} height={HEIGHT}>
        <Path
          d={ARC}
          stroke={colors.evergreen700}
          strokeWidth={STROKE}
          strokeLinecap="round"
          fill="none"
        />
        <AnimatedPath
          d={ARC}
          stroke={FILL[level]}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={`${LENGTH} ${LENGTH}`}
          animatedProps={animatedProps}
          fill="none"
        />
      </Svg>
      <View style={styles.center}>
        <AppText variant="h1" color="white">
          {over ? '100%+' : `${Math.round(target * 100)}%`}
        </AppText>
        <AppText variant="caption" color="onGreenMuted" align="center">
          {t('purchase.gaugeOf')}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'center', width: WIDTH, height: HEIGHT },
  center: {
    position: 'absolute',
    left: STROKE * 2,
    right: STROKE * 2,
    bottom: 0,
    alignItems: 'center',
  },
});
