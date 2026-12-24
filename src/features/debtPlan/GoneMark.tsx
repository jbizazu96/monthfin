import { Check } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import Animated, { ZoomIn, useReducedMotion } from 'react-native-reanimated';

import { colors, sizes } from '@/theme';

/**
 * The check at the top of "A debt is gone": a green circle with a harvest check inside a soft
 * harvest glow, popping in when the page opens. Reduce motion shows it still.
 */
export function GoneMark() {
  const reduceMotion = useReducedMotion();
  return (
    <Animated.View
      entering={reduceMotion ? undefined : ZoomIn.springify().damping(12)}
      style={styles.glow}
      importantForAccessibility="no-hide-descendants"
    >
      <View style={styles.ring}>
        <View style={styles.circle}>
          <Check size={sizes.icon + 8} color={colors.harvest} strokeWidth={3} />
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  glow: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: colors.amberWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 3,
    borderColor: colors.harvest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colors.evergreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
