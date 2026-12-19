import { TriangleAlert } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { useT } from '@/lib/i18n';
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
  const t = useT();
  return (
    <Screen scroll={false} popups={false} contentStyle={styles.center}>
      <View style={styles.icon}>
        <TriangleAlert size={sizes.icon} color={colors.amberInk} strokeWidth={sizes.iconStroke} />
      </View>
      <AppText variant="h1" align="center" accessibilityRole="header">
        {t('components.errorTitle')}
      </AppText>
      <AppText color="inkMuted" align="center">
        {t('components.errorBody')}
      </AppText>
      <Button label={t('components.tryAgain')} onPress={onRetry} style={styles.button} />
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
