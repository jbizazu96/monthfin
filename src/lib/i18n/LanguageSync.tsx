import { getLocales, useLocales } from 'expo-localization';
import { useEffect } from 'react';

import { updateMyLanguage, updatePhoneLanguage } from '@/lib/firebase';
import { useSession } from '@/lib/session';

import {
  languageOf,
  setPhoneLanguage,
  setPickedLanguage,
  setRememberedLanguage,
  setStartLanguage,
  startLanguage,
} from '.';
import { readDeviceLanguage, writeDeviceLanguage } from './deviceLanguage';

// The phone's language and the last pick on this phone right away, so the first screen
// (Log in, after logging out or restarting) already shows in the right one.
setPhoneLanguage(getLocales()[0]?.languageCode);
setRememberedLanguage(readDeviceLanguage());

/**
 * Keeps the app's language in step with the phone (it can change while MonthFin is open)
 * and with the person's choice in Your account (users/{uid}.language). Renders nothing;
 * sits inside SessionProvider in the root layout.
 */
export function LanguageSync() {
  const locales = useLocales();
  const phone = locales[0]?.languageCode;
  const { user, profile } = useSession();
  const picked = profile?.language ?? null;
  const uid = user?.uid;
  const saved = profile?.phoneLanguage;

  useEffect(() => {
    setPhoneLanguage(phone);
  }, [phone]);

  useEffect(() => {
    setPickedLanguage(picked);
  }, [picked]);

  // Signed in: the phone remembers the account's choice (none = follow the phone), so logging
  // out doesn't switch the Log in screen to another language. Signed out: keep what it knew.
  const hasProfile = !!profile;
  useEffect(() => {
    if (!hasProfile) return;
    setRememberedLanguage(picked);
    writeDeviceLanguage(picked);
  }, [hasProfile, picked]);

  // English or Français tapped on the sign-in screen is the newest pick (Josue's rule): it
  // becomes the account's language, even over one the account already had. Until the account
  // shows it, the app keeps showing that pick (no flash of the old language).
  useEffect(() => {
    if (!uid || !hasProfile) return;
    const chosen = startLanguage();
    if (!chosen) return;
    if (picked !== chosen) {
      setPickedLanguage(chosen);
      updateMyLanguage(uid, chosen);
      return;
    }
    setStartLanguage(null);
  }, [uid, hasProfile, picked]);

  // Emails and partner pushes are written on the server, later: keep it told.
  useEffect(() => {
    if (!uid || !profile) return;
    const language = languageOf(phone);
    if (saved !== language) updatePhoneLanguage(uid, language);
  }, [uid, profile, saved, phone]);

  return null;
}
