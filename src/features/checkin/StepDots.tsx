import { StyleSheet, View } from 'react-native';

import { colors, radius, space } from '@/theme';

/** The three dots under the check-in screens (decorative: each screen also says its step). */
export function StepDots({ step, onGreen }: { step: 1 | 2 | 3; onGreen?: boolean }) {
  return (
    <View style={styles.row} importantForAccessibility="no-hide-descendants" accessible={false}>
      {[1, 2, 3].map((n) => (
        <View
          key={n}
          style={[
            styles.dot,
            { backgroundColor: onGreen ? colors.evergreen700 : colors.border },
            n === step && [
              styles.current,
              { backgroundColor: onGreen ? colors.white : colors.evergreen },
            ],
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', gap: space.xs + 2 },
  dot: { width: 6, height: 6, borderRadius: radius.pill },
  current: { width: 28 },
});
