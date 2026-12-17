import { router, Tabs } from 'expo-router';

import { TabBar, Toast } from '@/components';
import { AlertsWatcher } from '@/features/alerts/useAlerts';
import { WinsWatcher } from '@/features/wins/WinsWatcher';
import { PaydayPrompt } from '@/features/paydays';
import { useNotificationLinks } from '@/lib/notifications/useNotificationLinks';
import { useHousehold } from '@/lib/session';

/**
 * Home, Activity, Coach, Profile with the custom tab bar and the + button (not on Coach).
 * The payday popup sits over all tabs, so it shows whichever tab is open on payday.
 * Tapping a reminder (like the monthly check-in) opens its screen from here, and the
 * over-budget heads-up and partner push are set up here (AlertsWatcher).
 */
export default function TabsLayout() {
  const session = useHousehold();
  useNotificationLinks();
  return (
    <>
      <Tabs
        screenOptions={{ headerShown: false }}
        tabBar={(props) => <TabBar {...props} onAdd={() => router.push('/add')} />}
      >
        <Tabs.Screen name="index" options={{ title: 'Home' }} />
        <Tabs.Screen name="activity" options={{ title: 'Activity' }} />
        <Tabs.Screen name="coach" options={{ title: 'Coach' }} />
        <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
      </Tabs>
      {session ? (
        <>
          <PaydayPrompt householdId={session.household.id} uid={session.user.uid} />
          <AlertsWatcher hid={session.household.id} uid={session.user.uid} />
          <WinsWatcher hid={session.household.id} uid={session.user.uid} />
        </>
      ) : null}
      <Toast />
    </>
  );
}
