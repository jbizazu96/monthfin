import { Check } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ZoomIn, useReducedMotion } from 'react-native-reanimated';

import { colors, radius, sizes } from '@/theme';

/** Where the small sparks sit around the check, and when each one appears. */
const SPARKS = [
  {
    style: { width: 14, height: 14, top: 14, left: 6, backgroundColor: colors.harvest },
    delay: 250,
  },
  {
    style: { width: 9, height: 9, top: 34, right: 0, backgroundColor: colors.evergreen },
    delay: 350,
  },
  {
    style: { width: 12, height: 12, bottom: 16, right: 10, backgroundColor: colors.harvest },
    delay: 450,
  },
  {
    style: { width: 8, height: 8, bottom: 30, left: 0, backgroundColor: colors.evergreen700 },
    delay: 550,
  },
];

/**
 * The celebration at the top of the check-in's last page: a green circle with a harvest check
 * that pops in, inside a soft mint halo, with sparks appearing one after another. Kept in its own
 * file so tests of the page don't load Reanimated. Reduce motion shows it still.
 */
export function DoneMark() {
  const reduceMotion = useReducedMotion();
  return (
    <View style={styles.halo} importantForAccessibility="no-hide-descendants">
      {SPARKS.map((spark, index) => (
        <Animated.View
          key={index}
          entering={reduceMotion ? undefined : FadeIn.delay(spark.delay).duration(300)}
          style={[styles.spark, spark.style]}
        />
      ))}
      <Animated.View
        entering={reduceMotion ? undefined : ZoomIn.springify().damping(11)}
        style={styles.ring}
      >
        <View style={styles.circle}>
          <Check size={sizes.icon * 2.2} color={colors.harvest} strokeWidth={3} />
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  halo: {
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: colors.mintWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    width: 124,
    height: 124,
    borderRadius: 62,
    borderWidth: 3,
    borderColor: colors.harvest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circle: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: colors.evergreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spark: { position: 'absolute', borderRadius: radius.pill },
});
