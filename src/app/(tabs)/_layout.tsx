import { router, Tabs } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { Platform } from 'react-native';

import { Toast } from '@/components';
import { AppleFab } from '@/components/AppleFab';
import { TabBar } from '@/components/TabBar';
import { AlertsWatcher } from '@/features/alerts/useAlerts';
import { WinsWatcher } from '@/features/wins/WinsWatcher';
import { PaydayPrompt } from '@/features/paydays';
import { ReminderSync } from '@/features/paydays/useReminderSync';
import { InterestSync } from '@/features/debts/InterestSync';
import { WriteLockSync } from '@/features/pro/WriteLockSync';
import { useWriteLocked } from '@/lib/paywall';
import { useNotificationLinks } from '@/lib/notifications/useNotificationLinks';
import { useT } from '@/lib/i18n';
import { useHousehold } from '@/lib/session';
import { colors } from '@/theme';

/** Opens Quick add (the + item and button). */
const openQuickAdd = () => router.push('/add');

/**
 * iPhone: Apple's own tab bar (Liquid Glass on iOS 26 and later, with its sliding bubble; it
 * stays full size while scrolling, Josue's choice). The + floats above it, like on Android
 * (Josue's choice), from AppleFab.
 */
function AppleTabs() {
  const t = useT();
  return (
    <NativeTabs tintColor={colors.evergreen} minimizeBehavior="never">
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>{t('components.tabHome')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="activity">
        <NativeTabs.Trigger.Label>{t('components.tabActivity')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'chart.bar', selected: 'chart.bar.fill' }} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="coach">
        <NativeTabs.Trigger.Label>{t('components.tabCoach')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'bubble.left', selected: 'bubble.left.fill' }} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Label>{t('components.tabProfile')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'person', selected: 'person.fill' }} />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

/**
 * Home, Activity, Coach, Profile. iPhone: Apple's tab bar (AppleTabs). Android: our floating
 * pill and the + button (not on Coach).
 * The payday popup sits over all tabs, so it shows whichever tab is open on payday.
 * Tapping a reminder (like the monthly check-in) opens its screen from here, and the
 * over-budget heads-up and partner push are set up here (AlertsWatcher).
 */
export default function TabsLayout() {
  const session = useHousehold();
  // Read only (no plan): no payday popup, it would only ask to log something.
  const locked = useWriteLocked();
  useNotificationLinks();
  return (
    <>
      {Platform.OS === 'ios' ? (
        <>
          <AppleTabs />
          <AppleFab onPress={openQuickAdd} />
        </>
      ) : (
        <Tabs
          screenOptions={{ headerShown: false }}
          tabBar={(props) => <TabBar {...props} onAdd={openQuickAdd} />}
        >
          <Tabs.Screen name="index" options={{ title: 'Home' }} />
          <Tabs.Screen name="activity" options={{ title: 'Activity' }} />
          <Tabs.Screen name="coach" options={{ title: 'Coach' }} />
          <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
          <Tabs.Screen name="quick-add" options={{ href: null }} />
        </Tabs>
      )}
      {session ? (
        <>
          <WriteLockSync />
          {locked ? null : (
            <PaydayPrompt householdId={session.household.id} uid={session.user.uid} />
          )}
          <ReminderSync hid={session.household.id} uid={session.user.uid} />
          <InterestSync hid={session.household.id} uid={session.user.uid} />
          <AlertsWatcher hid={session.household.id} uid={session.user.uid} />
          <WinsWatcher hid={session.household.id} uid={session.user.uid} />
        </>
      ) : null}
      <Toast />
    </>
  );
}
