import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Logo, NavHeader, Screen } from '@/components';
import { space } from '@/theme';

/**
 * Mockup 29 (Join) placeholder. Joining needs a secure way to add someone to a household
 * (a Cloud Function, or the owner's phone approving). That choice comes in Milestone 12.
 */
export function JoinScreen() {
  return (
    <Screen
      footer={<Button label="Create an account" onPress={() => router.replace('/sign-up')} />}
    >
      <NavHeader left={{ label: 'Back', onPress: () => router.back() }} />
      <Logo size={56} />
      <View style={styles.intro}>
        <AppText variant="h1" accessibilityRole="header">
          Joining with a code
        </AppText>
        <AppText color="inkMuted">
          Invite codes are coming in a later update. For now, your partner can share their phone, or
          you can create your own account.
        </AppText>
      </View>
      <Card tone="mint">
        <AppText variant="caption">
          When invites arrive, you’ll both log from your own phones into the same household, and
          every entry shows who added it.
        </AppText>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.sm },
});
