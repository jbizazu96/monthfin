import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';

import { showNotice } from '@/lib/dialog';
import { t } from '@/lib/i18n';

// MonthFin's public pages (Firebase Hosting, web/; built from docs/ by scripts/build-legal.mjs).
// Move to monthfin.com once that site is up.
export const PRIVACY_URL = 'https://www.monthfin.com/privacy';
export const TERMS_URL = 'https://www.monthfin.com/terms';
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
      title: t('profile.pageFailed'),
      message: t('profile.pageFailedBody', { url }),
    }),
  );
}

/** Contact us: a new email to info@monthfin.com in the phone's mail app. */
export function contactSupport(): void {
  const url = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(t('profile.mailSubject'))}`;
  Linking.openURL(url).catch(() =>
    showNotice({
      title: t('profile.writeUs'),
      message: t('profile.writeUsBody', { email: SUPPORT_EMAIL }),
    }),
  );
}
