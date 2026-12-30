import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Logo, NavHeader, Screen } from '@/components';
import { useT } from '@/lib/i18n';
import { usePendingInvite } from '@/lib/pendingInvite';
import { space } from '@/theme';

/**
 * From sign-in's "I have a code": joining needs your own account first, so this explains
 * the two steps and sends people to Create account. The code itself is typed on the
 * "Who is this budget for?" page ("I have an invite code").
 */
export function JoinScreen() {
  const t = useT();
  // From a monthfin.app/join link: the code waits for the Join page, after logging in.
  const code = usePendingInvite();
  return (
    <Screen
      footer={<Button label={t('auth.createAccount')} onPress={() => router.replace('/sign-up')} />}
    >
      <NavHeader left={{ label: t('common.back'), onPress: () => router.back() }} />
      <Logo size={56} />
      <View style={styles.intro}>
        <AppText variant="h1" accessibilityRole="header">
          {t('auth.joinTitle')}
        </AppText>
        <AppText color="inkMuted">{t('auth.joinBody')}</AppText>
      </View>
      {code ? (
        <Card style={styles.code}>
          <AppText variant="label" color="inkMuted">
            {t('auth.joinLinkCode')}
          </AppText>
          <AppText variant="h1" accessibilityLabel={code.split('').join(' ')}>
            {code}
          </AppText>
          <AppText variant="caption" color="inkMuted">
            {t('auth.joinLinkNote')}
          </AppText>
        </Card>
      ) : null}
      <Card tone="mint">
        <AppText variant="caption">{t('auth.joinNote')}</AppText>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.sm },
  code: { gap: space.xs },
});
