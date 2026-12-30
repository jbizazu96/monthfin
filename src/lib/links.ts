import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';

import { showNotice } from '@/lib/dialog';
import { currentLanguage, t } from '@/lib/i18n';
import { MAIL_APPS, type MailApp } from '@/lib/mailApps';

// MonthFin's public pages (Firebase Hosting, web/; built from docs/ by scripts/build-legal.mjs).
// The French translations live under /fr; the English versions are the ones that count.
const SITE = 'https://www.monthfin.com';

/** The Privacy Policy, in the app's language. */
export function privacyUrl(): string {
  return currentLanguage() === 'fr' ? `${SITE}/fr/confidentialite` : `${SITE}/privacy`;
}

/** The Terms of Use, in the app's language. */
export function termsUrl(): string {
  return currentLanguage() === 'fr' ? `${SITE}/fr/conditions` : `${SITE}/terms`;
}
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

/** "Write to us at info@monthfin.com", for a phone with no mail app (or "Other"). */
export function showSupportAddress(noApp = true): void {
  showNotice({
    title: t('profile.writeUs'),
    message: t(noApp ? 'profile.writeUsBody' : 'profile.writeUsOther', { email: SUPPORT_EMAIL }),
  });
}

/** Contact us: a new email to info@monthfin.com in the given app (the phone's default by default). */
export function contactSupport(app: MailApp = MAIL_APPS[0]): void {
  Linking.openURL(app.compose(SUPPORT_EMAIL, t('profile.mailSubject'))).catch(() =>
    showSupportAddress(),
  );
}
