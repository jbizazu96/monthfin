import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';

import { notificationUrl } from './index';

// Taps already handled, so a screen that mounts again doesn't open the same one twice.
const opened = new Set<string>();

/**
 * Open the screen a tapped notification names (for example the check-in reminder opens the
 * check-in). Works when the tap launched the app too. Use it only once signed in, in the tabs.
 */
export function useNotificationLinks(): void {
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!response) return;
    const id = response.notification.request.identifier + response.notification.date;
    if (opened.has(id)) return;
    opened.add(id);
    const url = notificationUrl(response.notification.request.content.data);
    if (url) router.push(url as Href);
  }, [response]);
}
