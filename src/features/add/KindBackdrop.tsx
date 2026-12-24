import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { categoryColors, colors } from '@/theme';

import type { Kind } from './logic';

/** A soft color for each kind, fading into the page (Josue's request). */
const WASH: Record<Kind, string> = {
  expense: colors.amberWash,
  income: colors.mintWash,
  debt: categoryColors.blue.bg,
  savings: categoryColors.teal.bg,
};
const KINDS: Kind[] = ['expense', 'income', 'debt', 'savings'];
const HEIGHT = 340;

/**
 * The faint color behind the top of Quick add, which follows the kind picked: warm for an
 * expense, green for income, blue for debt, teal for savings. It fades from one to the next.
 */
export function KindBackdrop({ kind }: { kind: Kind }) {
  const reduceMotion = useReducedMotion();
  const shown = useSharedValue(KINDS.indexOf(kind));
  useEffect(() => {
    const next = KINDS.indexOf(kind);
    shown.value = reduceMotion ? next : withTiming(next, { duration: 280 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, reduceMotion]);
  return (
    <View pointerEvents="none" style={styles.wrap} importantForAccessibility="no-hide-descendants">
      {KINDS.map((k, index) => (
        <Layer key={k} index={index} shown={shown} color={WASH[k]} />
      ))}
    </View>
  );
}

function Layer({
  index,
  shown,
  color,
}: {
  index: number;
  shown: SharedValue<number>;
  color: string;
}) {
  const style = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - Math.abs(shown.value - index)),
  }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={`wash-${index}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={color} stopOpacity={1} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#wash-${index})`} />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, left: 0, right: 0, height: HEIGHT },
});
