import { Sparkles } from 'lucide-react-native';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { colors, radius, sizes } from '@/theme';

/**
 * The green square with Coach's harvest sparkles, which twinkle now and then (a small grow and
 * turn every few seconds). Reduce motion keeps it still.
 */
export function SparkleMark() {
  const reduceMotion = useReducedMotion();
  const twinkle = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) {
      twinkle.value = 0;
      return;
    }
    const ease = Easing.inOut(Easing.quad);
    twinkle.value = withRepeat(
      withSequence(
        withDelay(1800, withTiming(1, { duration: 420, easing: ease })),
        withTiming(0, { duration: 520, easing: ease }),
      ),
      -1,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduceMotion]);
  const sparkle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + 0.18 * twinkle.value }, { rotate: `${twinkle.value * 14}deg` }],
  }));
  const glow = useAnimatedStyle(() => ({
    opacity: 0.35 * twinkle.value,
    transform: [{ scale: 0.6 + 0.5 * twinkle.value }],
  }));
  return (
    <View style={styles.mark}>
      <Animated.View style={[styles.glow, glow]} />
      <Animated.View style={sparkle}>
        <Sparkles size={sizes.iconSmall} color={colors.harvest} strokeWidth={sizes.iconStroke} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.evergreen,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  glow: {
    position: 'absolute',
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.harvest,
  },
});
