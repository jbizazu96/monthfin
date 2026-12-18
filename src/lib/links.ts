import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';

import { showNotice } from '@/lib/dialog';

// MonthFin's public pages (Firebase Hosting, web/; built from docs/ by scripts/build-legal.mjs).
// Move to monthfin.com once that site is up.
export const PRIVACY_URL = 'https://monthfin.web.app/privacy';
export const TERMS_URL = 'https://monthfin.web.app/terms';
export const SUPPORT_EMAIL = 'info@monthfin.com';

/** "MonthFin 1.0.0", from app.json. */
export function appVersionLabel(): string {
  const version = Constants.expoConfig?.version;
  return version ? `MonthFin ${version}` : 'MonthFin';
}

/** Open a MonthFin page in the in-app browser (Safari or Chrome sheet). */
export function openPage(url: string): void {
  WebBrowser.openBrowserAsync(url).catch(() =>
    showNotice({
      tone: 'warning',
      title: 'Couldn’t open the page',
      message: `Check your connection and try again. The page is at ${url}`,
    }),
  );
}

/** Contact us: a new email to info@monthfin.com in the phone's mail app. */
export function contactSupport(): void {
  const url = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('MonthFin help')}`;
  Linking.openURL(url).catch(() =>
    showNotice({
      title: 'Write to us',
      message: `There’s no mail app set up on this phone. Write to ${SUPPORT_EMAIL} from any email and we’ll get back to you.`,
    }),
  );
}
