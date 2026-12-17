import { TriangleAlert } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { colors, sizes, space } from '@/theme';

import { AppText } from './AppText';
import { Button } from './Button';
import { Screen } from './Screen';

export interface ErrorScreenProps {
  /** Draws the page again (Expo Router's `retry`). */
  onRetry: () => void;
}

/**
 * Shown instead of a page that crashed (Expo Router's ErrorBoundary). Calm words, one way
 * forward. The error itself goes to the developer log only; nothing is sent anywhere.
 */
export function ErrorScreen({ onRetry }: ErrorScreenProps) {
  return (
    <Screen scroll={false} popups={false} contentStyle={styles.center}>
      <View style={styles.icon}>
        <TriangleAlert size={sizes.icon} color={colors.amberInk} strokeWidth={sizes.iconStroke} />
      </View>
      <AppText variant="h1" align="center" accessibilityRole="header">
        Something went wrong
      </AppText>
      <AppText color="inkMuted" align="center">
        This page didn’t load. Your money data is safe. Try again, and if it keeps happening, close
        MonthFin and open it again.
      </AppText>
      <Button label="Try again" onPress={onRetry} style={styles.button} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { justifyContent: 'center', alignItems: 'center', gap: space.md },
  icon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.amberWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  button: { alignSelf: 'stretch', marginTop: space.lg },
});
