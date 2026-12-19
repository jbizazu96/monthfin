import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useT } from '@/lib/i18n';
import { colors, space } from '@/theme';

import { Screen } from './Screen';

/**
 * A small spinner while a list or number is still loading. Most of the time the phone's
 * copy of the data answers at once, so this only shows on a first start or a slow phone.
 */
export function Loading() {
  const t = useT();
  return (
    <View
      style={styles.inline}
      accessible
      accessibilityLabel={t('components.loading')}
      accessibilityRole="progressbar"
    >
      <ActivityIndicator color={colors.evergreen} />
    </View>
  );
}

/** A whole page that is still loading, instead of a blank screen. */
export function LoadingScreen({ tone = 'linen' }: { tone?: 'linen' | 'green' }) {
  const t = useT();
  return (
    <Screen scroll={false} tone={tone} contentStyle={styles.center}>
      <View accessible accessibilityLabel={t('components.loading')} accessibilityRole="progressbar">
        <ActivityIndicator
          size="large"
          color={tone === 'green' ? colors.white : colors.evergreen}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  inline: { paddingVertical: space.xxl, alignItems: 'center' },
  center: { justifyContent: 'center', alignItems: 'center' },
});
