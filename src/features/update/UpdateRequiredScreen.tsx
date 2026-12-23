import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Button, Logo } from '@/components';
import { storeUrl } from '@/lib/device/current';
import { t, useT } from '@/lib/i18n';
import { colors, space } from '@/theme';

/**
 * Shown instead of the whole app when this version is older than the minimum set on the admin
 * dashboard (for a bug or a change that old versions can't handle). Nothing else opens; the
 * budget stays safe on the server and on the phone.
 */
export function UpdateRequiredScreen() {
  useT();
  const url = storeUrl();

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Logo size={72} />
        <View style={styles.text}>
          <AppText variant="h1" align="center" accessibilityRole="header">
            {t('update.title')}
          </AppText>
          <AppText color="inkMuted" align="center">
            {t('update.body')}
          </AppText>
        </View>
        {url ? (
          <Button
            label={t('update.button')}
            onPress={() => void Linking.openURL(url).catch(() => undefined)}
          />
        ) : (
          <AppText variant="bodyStrong" align="center">
            {Platform.OS === 'ios' ? t('update.noStoreIos') : t('update.noStoreAndroid')}
          </AppText>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.linen },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'stretch',
    gap: space.xxl,
    padding: space.xxl,
  },
  text: { gap: space.md, alignItems: 'center' },
});
