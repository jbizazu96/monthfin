import { useFonts } from 'expo-font';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, StyleSheet } from 'react-native';
import type { ErrorBoundaryProps } from 'expo-router';

import { DialogHost, ErrorScreen } from '@/components';

import { clearScheduledReminders, configureNotifications } from '@/lib/notifications';
import { InviteLinkWatcher } from '@/features/settings/InviteLinkWatcher';
import { UpdateRequiredScreen } from '@/features/update/UpdateRequiredScreen';
import { isOlder, useAppConfig } from '@/lib/appConfig';
import { appVersion } from '@/lib/device/current';
import { DeviceSync } from '@/lib/device/DeviceSync';
import { reportCrash } from '@/lib/firebase/functions';
import { PurchasesSync } from '@/lib/purchases/PurchasesSync';
import { setPaywallOpener } from '@/lib/paywall';
import { useLanguage } from '@/lib/i18n';
import { LanguageSync } from '@/lib/i18n/LanguageSync';
import { SessionProvider, useSession } from '@/lib/session';
import { colors, fontAssets } from '@/theme';

// Keep the splash screen up until fonts are loaded and we know who is signed in.
SplashScreen.preventAutoHideAsync().catch(() => undefined);
configureNotifications();

/** A page that crashes shows a calm "Something went wrong" with Try again (not a red screen). */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  // Counted once per crash on the dashboard (phone and app version only; not in development).
  useEffect(() => {
    if (__DEV__) console.warn(error);
    else reportCrash(Platform.OS, appVersion());
  }, [error]);
  return <ErrorScreen onRetry={retry} />;
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  // The gesture root lets rows swipe (Past chats: swipe left to delete).
  return (
    <GestureHandlerRootView style={styles.root}>
      <SessionProvider>
        <LanguageSync />
        <DeviceSync />
        <PurchasesSync />
        <StatusBar style="dark" />
        <UpdateGate ready={fontsLoaded || !!fontError}>
          <RootNavigator ready={fontsLoaded || !!fontError} />
        </UpdateGate>
        <DialogHost fallback />
      </SessionProvider>
    </GestureHandlerRootView>
  );
}

/**
 * A version older than the minimum set on the admin dashboard opens only "Time to update
 * MonthFin" (before logging in too). Until the setting loads, the app opens as usual.
 */
function UpdateGate({ ready, children }: { ready: boolean; children: ReactNode }) {
  const config = useAppConfig();
  if (ready && config && isOlder(appVersion(), config.minVersion)) return <UpdateRequiredScreen />;
  return children;
}

/**
 * The auth gate. Each group of screens is only reachable in the right state; when the
 * state changes (sign in, household created, onboarding finished, sign out) Expo Router
 * moves to the first screen that is allowed.
 */
function RootNavigator({ ready }: { ready: boolean }) {
  const { status: liveStatus } = useSession();
  const language = useLanguage();
  // After the first load, keep showing the last known screens while a change loads
  // (for example, the new household right after "Continue"). Unmounting the whole stack
  // for that split second made the screen blink and jump back to the first page.
  const [status, setStatus] = useState(liveStatus);
  if (liveStatus !== 'loading' && liveStatus !== status) setStatus(liveStatus);
  // A new language (Profile → Language) builds every page again, as if MonthFin restarted, on
  // the same pages. Android drops the new words sent to pages hidden under the Language page
  // (Profile, the other tabs), even when they are redrawn later; only new pages show them.
  // Not before the app is open: Log in's English · Français switch keeps what was typed.
  const [pagesKey, setPagesKey] = useState(0);
  const [pagesLanguage, setPagesLanguage] = useState(language);
  if (language !== pagesLanguage) {
    setPagesLanguage(language);
    if (status === 'ready') setPagesKey((key) => key + 1);
  }
  const loading = !ready || status === 'loading';

  // No household on this phone anymore (for example, removed from one): its reminders stop.
  useEffect(() => {
    if (status === 'needsHousehold') clearScheduledReminders();
  }, [status]);

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync().catch(() => undefined);
  }, [loading]);

  // Adding or changing something with no plan opens the plans as a page over the current one.
  useEffect(() => {
    setPaywallOpener(() => router.push('/paywall'));
    return () => setPaywallOpener(null);
  }, []);

  if (loading) return null;

  return (
    <>
      <InviteLinkWatcher status={status} />
      <Stack
        key={pagesKey}
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.linen } }}
      >
        <Stack.Protected guard={status === 'ready'}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="add" options={{ presentation: 'modal' }} />
          <Stack.Screen name="paywall" options={{ presentation: 'modal' }} />
          <Stack.Screen name="category/[id]" />
          <Stack.Screen name="entry/[id]" options={{ presentation: 'modal' }} />
          <Stack.Screen name="debts/[id]/index" />
          <Stack.Screen
            name="debts/[id]/paid"
            options={{ presentation: 'modal', gestureEnabled: false }}
          />
          <Stack.Screen name="debts/[id]/edit" options={{ presentation: 'modal' }} />
          <Stack.Screen name="entries" />
          <Stack.Screen name="feedback" options={{ presentation: 'modal' }} />
          <Stack.Screen name="coach/history" />
          <Stack.Screen name="coach/ask" options={{ presentation: 'modal' }} />
          <Stack.Screen name="goals/index" />
          <Stack.Screen name="goals/new" options={{ presentation: 'modal' }} />
          <Stack.Screen name="goals/[id]/deposit" options={{ presentation: 'modal' }} />
          <Stack.Screen
            name="goals/[id]/reached"
            options={{ presentation: 'modal', gestureEnabled: false }}
          />
          <Stack.Screen name="bills/index" />
          <Stack.Screen name="bills/new" options={{ presentation: 'modal' }} />
          <Stack.Screen name="bills/[id]" options={{ presentation: 'modal' }} />
          <Stack.Screen name="loan-calculator" options={{ presentation: 'modal' }} />
          <Stack.Screen name="plan" />
          <Stack.Screen
            name="pro/welcome"
            options={{ presentation: 'modal', gestureEnabled: false }}
          />
          <Stack.Screen name="pay/index" />
          <Stack.Screen name="pay/result" />
          <Stack.Screen name="pay/compare" />
          <Stack.Screen name="pay/keep" />
          <Stack.Screen name="purchase/new" />
          <Stack.Screen name="purchase/check" />
          <Stack.Screen name="purchase/plan" />
          <Stack.Screen name="debt-plan/index" />
          <Stack.Screen name="debt-plan/compare" />
          <Stack.Screen name="accounts" />
          <Stack.Screen name="paychecks" />
          <Stack.Screen name="wins" />
          <Stack.Screen name="year-review" />
          <Stack.Screen name="settings/categories" />
          <Stack.Screen name="settings/reminders" />
          <Stack.Screen name="settings/account" />
          <Stack.Screen name="settings/invite" />
          <Stack.Screen name="settings/language" />
          <Stack.Screen name="settings/export" />
          <Stack.Screen
            name="checkin"
            options={{ presentation: 'fullScreenModal', gestureEnabled: false }}
          />
        </Stack.Protected>
        <Stack.Protected guard={status === 'signedOut'}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={status === 'needsEmail'}>
          <Stack.Screen name="verify-email" />
        </Stack.Protected>
        <Stack.Protected guard={status === 'needsHousehold' || status === 'onboarding'}>
          <Stack.Screen name="(onboarding)" />
        </Stack.Protected>
        <Stack.Protected guard={__DEV__ && status === 'ready'}>
          <Stack.Screen name="dev/components" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
