import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { colors } from '@/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * A round progress ring for a Home goal, with the goal's icon in the middle. It fills to the
 * share when it first shows (Reduce motion: already filled). `size` and `track` let other pages
 * use a bigger ring on a white card (the debt page's "Paid off so far").
 */
export function GoalRing({
  share,
  children,
  size: SIZE = 56,
  track = colors.card,
}: {
  share: number;
  children: ReactNode;
  size?: number;
  track?: string;
}) {
  const STROKE = SIZE >= 72 ? 7 : 5;
  const R = (SIZE - STROKE) / 2;
  const CIRCUMFERENCE = 2 * Math.PI * R;
  const reduceMotion = useReducedMotion();
  const target = Math.min(1, Math.max(0, share));
  const filled = useSharedValue(reduceMotion ? target : 0);
  useEffect(() => {
    filled.value = reduceMotion ? target : withTiming(target, { duration: 700 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, reduceMotion]);
  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: CIRCUMFERENCE * (1 - filled.value),
  }));
  return (
    <View
      style={[styles.wrap, { width: SIZE, height: SIZE }]}
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={SIZE} height={SIZE} style={styles.svg}>
        <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} stroke={track} strokeWidth={STROKE} fill="none" />
        <AnimatedCircle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={R}
          stroke={colors.evergreen}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
          animatedProps={animatedProps}
          fill="none"
          // Start at the top, going clockwise.
          transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
        />
      </Svg>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
  svg: { position: 'absolute' },
});
