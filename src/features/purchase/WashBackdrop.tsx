import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

const HEIGHT = 320;

/**
 * A soft color behind the top of a Big purchase page, fading into the page (like Quick add's):
 * the kind's color on step 1, the verdict's on "Can we afford it?". A new color fades in.
 */
export function WashBackdrop({ color }: { color: string }) {
  const reduceMotion = useReducedMotion();
  return (
    <View pointerEvents="none" style={styles.wrap} importantForAccessibility="no-hide-descendants">
      <Animated.View
        key={color}
        entering={reduceMotion ? undefined : FadeIn.duration(320)}
        style={StyleSheet.absoluteFill}
      >
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="purchaseWash" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={color} stopOpacity={1} />
              <Stop offset="1" stopColor={color} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#purchaseWash)" />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, left: 0, right: 0, height: HEIGHT },
});
