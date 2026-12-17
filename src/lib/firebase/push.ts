import {
  deleteToken,
  getMessaging,
  getToken,
  onMessage,
  onTokenRefresh,
  registerDeviceForRemoteMessages,
} from '@react-native-firebase/messaging';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { deletePushToken, savePushToken } from './alerts';

// Push notifications (only "partner activity" for now). The server sends them through
// Firebase Cloud Messaging; they never include amounts. Everything else is local reminders.

let current: { uid: string; token: string } | null = null;
let stopListening: (() => void) | null = null;

/**
 * Get this phone's push token and save it under the person, so the server can reach them.
 * Safe to call again; it only does the work once per person. Fails quietly when the phone
 * can't get push (for example an iPhone build without an APNs key yet).
 */
export async function registerForPush(uid: string): Promise<void> {
  if (current?.uid === uid) return;
  try {
    const messaging = getMessaging();
    if (Platform.OS === 'ios') await registerDeviceForRemoteMessages(messaging);
    const token = await getToken(messaging);
    current = { uid, token };
    await savePushToken(uid, token);
    stopListening?.();
    const stopRefresh = onTokenRefresh(messaging, (next) => {
      if (!current) return;
      current = { uid: current.uid, token: next };
      savePushToken(current.uid, next).catch(() => undefined);
    });
    // While the app is open, the phone doesn't show push banners by itself: show it here.
    const stopMessages = onMessage(messaging, (message) => {
      const { title, body } = message.notification ?? {};
      if (!title && !body) return;
      Notifications.scheduleNotificationAsync({
        content: { title: title ?? 'MonthFin', body: body ?? '' },
        trigger: null,
      }).catch(() => undefined);
    });
    stopListening = () => {
      stopRefresh();
      stopMessages();
    };
  } catch {
    current = null;
  }
}

/**
 * Before logging out: stop this phone getting the person's notifications. Gives up after a
 * few seconds when offline, so logging out never hangs.
 */
export async function forgetPush(): Promise<void> {
  const was = current;
  current = null;
  stopListening?.();
  stopListening = null;
  if (!was) return;
  const timeout = new Promise<void>((resolve) => setTimeout(resolve, 3000));
  await Promise.race([
    Promise.all([
      deletePushToken(was.uid, was.token),
      // A new token next time, so an old one saved anywhere stops working.
      deleteToken(getMessaging()),
    ]).catch(() => undefined),
    timeout,
  ]);
}
