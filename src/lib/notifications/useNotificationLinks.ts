import {
  getInitialNotification,
  getMessaging,
  onNotificationOpenedApp,
} from '@react-native-firebase/messaging';
import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';

import { notificationUrl } from './index';

// Taps already handled, so a screen that mounts again doesn't open the same one twice.
const opened = new Set<string>();
let lastOpen = { url: '', at: 0 };

/** Open a notification's page, once: both notification systems can report the same tap. */
function openOnce(url: string) {
  const now = Date.now();
  if (url === lastOpen.url && now - lastOpen.at < 3000) return;
  lastOpen = { url, at: now };
  router.push(url as Href);
}

/**
 * Open the screen a tapped notification names (for example the check-in reminder opens the
 * check-in, partner activity opens All entries). Works for local reminders and for pushes,
 * also when the tap launched the app. Use it only once signed in, in the tabs.
 */
export function useNotificationLinks(): void {
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!response) return;
    const id = response.notification.request.identifier + response.notification.date;
    if (opened.has(id)) return;
    opened.add(id);
    const url = notificationUrl(response.notification.request.content.data);
    if (url) openOnce(url);
  }, [response]);

  // Pushes from the server (partner activity) that the phone showed while MonthFin was
  // closed or in the background.
  useEffect(() => {
    const messaging = getMessaging();
    const open = (message: { messageId?: string; data?: unknown } | null) => {
      if (!message) return;
      const id = `push:${message.messageId ?? ''}`;
      if (opened.has(id)) return;
      opened.add(id);
      const url = notificationUrl(message.data);
      if (url) openOnce(url);
    };
    getInitialNotification(messaging)
      .then(open)
      .catch(() => undefined);
    return onNotificationOpenedApp(messaging, open);
  }, []);
}
