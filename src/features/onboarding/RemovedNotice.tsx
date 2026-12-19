import { router } from 'expo-router';
import { UserMinus } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, NavHeader, Screen } from '@/components';
import { clearRemovedNote, reportWriteError, signOutUser } from '@/lib/firebase';
import { possessive, useT } from '@/lib/i18n';
import { colors, radius, sizes, space } from '@/theme';
import type { RemovedFrom } from '@/types';

/**
 * Shown instead of "Who is this budget for?" when the owner removed this person from their
 * household (users/{uid}.removedFrom). It says what happened, without blame, and offers the two
 * ways on: a budget of their own, or a new code from the owner. Either choice clears the note,
 * so it shows once (also at the next sign-in if the app was closed when it happened).
 */
export function RemovedNotice({ uid, removed }: { uid: string; removed: RemovedFrom }) {
  // The owner's MonthFin Pro Couple plan ended 7 days ago: same choices, calmer words.
  const planEnded = removed.reason === 'plan-ended';
  const t = useT();
  const names = {
    owner: removed.ownerName,
    whose: possessive(removed.ownerName),
    household: removed.householdName,
  };
  function clear() {
    // Not awaited: works offline, and the screen moves on as soon as it's saved locally.
    clearRemovedNote(uid).catch(reportWriteError('clearRemovedNote'));
  }

  return (
    <Screen
      footer={
        <View style={styles.buttons}>
          <Button
            label={t(planEnded ? 'onboarding.removed.continueFree' : 'onboarding.removed.startOwn')}
            onPress={clear}
          />
          <Button
            variant="secondary"
            label={t('onboarding.removed.newCode')}
            accessibilityHint={t('onboarding.removed.newCodeHint')}
            onPress={() => {
              clear();
              router.push('/join');
            }}
          />
        </View>
      }
    >
      <NavHeader left={{ label: t('common.logOut'), onPress: () => signOutUser() }} />
      <View style={styles.icon} accessibilityElementsHidden>
        <UserMinus size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
      </View>
      <View style={styles.text}>
        <AppText variant="h1" accessibilityRole="header">
          {planEnded
            ? t('onboarding.removed.planEndedTitle', names)
            : t('onboarding.removed.removedTitle', names)}
        </AppText>
        {planEnded ? (
          <>
            <AppText color="inkMuted">{t('onboarding.removed.planEndedBody', names)}</AppText>
            <AppText color="inkMuted">{t('onboarding.removed.planEndedRenew', names)}</AppText>
          </>
        ) : (
          <>
            <AppText color="inkMuted">{t('onboarding.removed.removedBody', names)}</AppText>
            <AppText color="inkMuted">{t('onboarding.removed.removedWays', names)}</AppText>
          </>
        )}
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
