import { router } from 'expo-router';
import { UserMinus } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, NavHeader, Screen } from '@/components';
import { clearRemovedNote, reportWriteError, signOutUser } from '@/lib/firebase';
import { colors, radius, sizes, space } from '@/theme';
import type { RemovedFrom } from '@/types';

/**
 * Shown instead of "Who is this budget for?" when the owner removed this person from their
 * household (users/{uid}.removedFrom). It says what happened, without blame, and offers the two
 * ways on: a budget of their own, or a new code from the owner. Either choice clears the note,
 * so it shows once (also at the next sign-in if the app was closed when it happened).
 */
export function RemovedNotice({ uid, removed }: { uid: string; removed: RemovedFrom }) {
  function clear() {
    // Not awaited: works offline, and the screen moves on as soon as it's saved locally.
    clearRemovedNote(uid).catch(reportWriteError('clearRemovedNote'));
  }

  return (
    <Screen
      footer={
        <View style={styles.buttons}>
          <Button label="Start my own budget" onPress={clear} />
          <Button
            variant="secondary"
            label="I have a new invite code"
            accessibilityHint="Join a household with a code"
            onPress={() => {
              clear();
              router.push('/join');
            }}
          />
        </View>
      }
    >
      <NavHeader left={{ label: 'Log out', onPress: () => signOutUser() }} />
      <View style={styles.icon} accessibilityElementsHidden>
        <UserMinus size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
      </View>
      <View style={styles.text}>
        <AppText variant="h1" accessibilityRole="header">
          You’re no longer in {removed.householdName}
        </AppText>
        <AppText color="inkMuted">
          {removed.ownerName} removed you from this budget. The entries you logged stay with it.
        </AppText>
        <AppText color="inkMuted">
          You can start a budget of your own. Or, if you’d like to be back in, ask{' '}
          {removed.ownerName} for a new invite code.
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  buttons: { gap: space.sm },
  icon: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: colors.mintWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { gap: space.md },
});
