import { router } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, CheckRow, NavHeader, Screen } from '@/components';
import { useT } from '@/lib/i18n';
import { requestNotificationPermission } from '@/lib/notifications';
import { colors, radius, sizes, space } from '@/theme';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';

import { useOnboarding } from './OnboardingContext';
import { useStepChanged } from './useStepChanged';

/** Mockup 8: A little nudge helps. Asks for notification permission. */
export function RemindersScreen() {
  const t = useT();
  const { draft, update } = useOnboarding();
  const [settings, setSettings] = useState(draft.reminders);
  const [busy, setBusy] = useState(false);

  async function turnOn() {
    setBusy(true);
    const granted = await requestNotificationPermission().catch(() => false);
    update({ reminders: { ...settings, enabled: granted } });
    setBusy(false);
    router.push('/ready');
  }

  function notNow() {
    update({ reminders: { ...settings, enabled: false } });
    router.push('/ready');
  }

  // Going back with reminders switched but not saved asks YES / NO to keep the choices.
  const { enabled: _shown, ...choices } = settings;
  const { enabled, ...savedChoices } = draft.reminders;
  useUnsavedChanges(useStepChanged(choices, savedChoices), () => {
    update({ reminders: { ...settings, enabled } });
    return true;
  });

  const toggle = (key: 'daily' | 'paydays' | 'bills' | 'checkin') =>
    setSettings((s) => ({ ...s, [key]: !s[key] }));
  const anyOn = settings.daily || settings.paydays || settings.bills || settings.checkin;

  return (
    <Screen
      footer={
        <>
          <Button
            label={t('onboarding.reminders.turnOn')}
            onPress={turnOn}
            loading={busy}
            disabled={!anyOn}
          />
          <Button variant="text" label={t('onboarding.reminders.notNow')} onPress={notNow} />
        </>
      }
    >
      <NavHeader left={{ label: t('common.back'), onPress: () => router.back() }} />
      <View style={styles.bell}>
        <Bell size={sizes.icon} color={colors.amberInk} strokeWidth={sizes.iconStroke} />
      </View>
      <View style={styles.intro}>
        <AppText variant="h1" accessibilityRole="header">
          {t('onboarding.reminders.title')}
        </AppText>
        <AppText color="inkMuted">{t('onboarding.reminders.intro')}</AppText>
      </View>
      <Card flush>
        <CheckRow
          title={t('onboarding.reminders.daily')}
          subtitle={t('onboarding.reminders.dailySub')}
          checked={settings.daily}
          onToggle={() => toggle('daily')}
        />
        <CheckRow
          divider
          title={t('onboarding.reminders.paydays')}
          subtitle={t('onboarding.reminders.paydaysSub')}
          checked={settings.paydays}
          onToggle={() => toggle('paydays')}
        />
        <CheckRow
          divider
          title={t('onboarding.reminders.bills')}
          subtitle={t('onboarding.reminders.billsSub')}
          checked={settings.bills}
          onToggle={() => toggle('bills')}
        />
        <CheckRow
          divider
          title={t('onboarding.reminders.checkin')}
          subtitle={t('onboarding.reminders.checkinSub')}
          checked={settings.checkin}
          onToggle={() => toggle('checkin')}
        />
      </Card>
      <AppText variant="caption" color="inkMuted">
        {t('onboarding.reminders.private')}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  bell: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.amberWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  intro: { gap: space.sm },
});
