import { getLocales, useLocales } from 'expo-localization';
import { useEffect } from 'react';

import { updateMyLanguage, updatePhoneLanguage } from '@/lib/firebase';
import { useSession } from '@/lib/session';

import {
  languageOf,
  setPhoneLanguage,
  setPickedLanguage,
  setStartLanguage,
  startLanguage,
} from '.';

// The phone's language right away, so the first screen already shows in it.
setPhoneLanguage(getLocales()[0]?.languageCode);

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

  // English or Français tapped on the sign-in screen becomes the account's language, unless
  // the account already has one (then that one wins).
  const hasProfile = !!profile;
  useEffect(() => {
    if (!uid || !hasProfile) return;
    const chosen = startLanguage();
    if (!chosen) return;
    if (picked === null) updateMyLanguage(uid, chosen);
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
