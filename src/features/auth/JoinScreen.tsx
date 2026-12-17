import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Logo, NavHeader, Screen } from '@/components';
import { space } from '@/theme';

/**
 * From sign-in's "I have a code": joining needs your own account first, so this explains
 * the two steps and sends people to Create account. The code itself is typed on the
 * "Who is this budget for?" page ("I have an invite code").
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
          First create your own account. Then, on “Who is this budget for?”, tap “I have an invite
          code” and type the code your partner sent you.
        </AppText>
      </View>
      <Card tone="mint">
        <AppText variant="caption">
          You’ll both log from your own phones into the same household, and every entry shows who
          added it. Already have an account? Sign in, and the same button is there.
        </AppText>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.sm },
});
