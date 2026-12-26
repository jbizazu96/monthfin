import { router } from 'expo-router';
import {
  Bell,
  BellPlus,
  CalendarCheck,
  ClipboardCheck,
  Receipt,
  ShieldCheck,
  Wallet,
} from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { AppText, Button, Card, CheckRow, NavHeader, RowIcon, Screen } from '@/components';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { useT } from '@/lib/i18n';
import { requestNotificationPermission } from '@/lib/notifications';
import { colors, sizes, space } from '@/theme';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';

import { OnboardingHero } from './OnboardingHero';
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
      backdrop={<WashBackdrop color={colors.mintWash} />}
      floatFooter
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
      <Rise order={0}>
        <OnboardingHero
          icon={Bell}
          title={t('onboarding.reminders.title')}
          intro={t('onboarding.reminders.intro')}
        />
      </Rise>
      <Rise order={1}>
        <Card flush>
          <CheckRow
            left={<RowIcon icon={CalendarCheck} tint="green" />}
            title={t('onboarding.reminders.daily')}
            subtitle={t('onboarding.reminders.dailySub')}
            checked={settings.daily}
            onToggle={() => toggle('daily')}
          />
          <CheckRow
            divider
            left={<RowIcon icon={Wallet} tint="teal" />}
            title={t('onboarding.reminders.paydays')}
            subtitle={t('onboarding.reminders.paydaysSub')}
            checked={settings.paydays}
            onToggle={() => toggle('paydays')}
          />
          <CheckRow
            divider
            left={<RowIcon icon={Receipt} tint="amber" />}
            title={t('onboarding.reminders.bills')}
            subtitle={t('onboarding.reminders.billsSub')}
            checked={settings.bills}
            onToggle={() => toggle('bills')}
          />
          <CheckRow
            divider
            left={<RowIcon icon={ClipboardCheck} tint="blue" />}
            title={t('onboarding.reminders.checkin')}
            subtitle={t('onboarding.reminders.checkinSub')}
            checked={settings.checkin}
            onToggle={() => toggle('checkin')}
          />
        </Card>
      </Rise>
      <Rise order={2}>
        <Card tone="mint" style={styles.note}>
          <BellPlus
            size={sizes.iconSmall}
            color={colors.evergreen}
            strokeWidth={sizes.iconStroke}
          />
          <AppText variant="caption" color="inkMuted" style={styles.flex}>
            {t('onboarding.reminders.alsoOn')}
          </AppText>
        </Card>
      </Rise>
      <Rise order={3}>
        <Card tone="mint" style={styles.note}>
          <ShieldCheck
            size={sizes.iconSmall}
            color={colors.evergreen}
            strokeWidth={sizes.iconStroke}
          />
          <AppText variant="caption" color="inkMuted" style={styles.flex}>
            {t('onboarding.reminders.private')}
          </AppText>
        </Card>
      </Rise>
    </Screen>
  );
}

const styles = StyleSheet.create({
  note: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
});
