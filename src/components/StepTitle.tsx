import { StyleSheet, View } from 'react-native';

import { colors, space } from '@/theme';

import { AppText } from './AppText';

/**
 * A numbered step title in a form: a small green circle with the number, then the words
 * ("1 How much extra each month?"). The number is for the eye; screen readers read the title.
 */
export function StepTitle({ n, title }: { n: number; title: string }) {
  return (
    <View style={styles.row}>
      <View style={styles.number} importantForAccessibility="no-hide-descendants">
        {/* The number stays small enough for its circle with large text. */}
        <AppText variant="label" color="white" maxFontSizeMultiplier={1.2}>
          {n}
        </AppText>
      </View>
      <AppText variant="h2" accessibilityRole="header" style={styles.title}>
        {title}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  number: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.evergreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { flex: 1 },
});
