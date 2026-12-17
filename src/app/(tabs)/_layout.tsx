import { router, Tabs } from 'expo-router';

import { TabBar } from '@/components';
import { PaydayPrompt } from '@/features/paydays';
import { useNotificationLinks } from '@/lib/notifications/useNotificationLinks';
import { useHousehold } from '@/lib/session';

/**
 * Home, Activity, Profile with the custom tab bar and the + button on every tab.
 * The payday popup sits over all tabs, so it shows whichever tab is open on payday.
 * Tapping a reminder (like the monthly check-in) opens its screen from here.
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
        <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
      </Tabs>
      {session ? <PaydayPrompt householdId={session.household.id} uid={session.user.uid} /> : null}
    </>
  );
}
