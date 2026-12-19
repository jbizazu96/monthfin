import { getLocales, useLocales } from 'expo-localization';
import { useEffect } from 'react';

import { useSession } from '@/lib/session';

import { setPhoneLanguage, setPickedLanguage } from '.';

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
  const picked = useSession().profile?.language ?? null;

  useEffect(() => {
    setPhoneLanguage(phone);
  }, [phone]);

  useEffect(() => {
    setPickedLanguage(picked);
  }, [picked]);

  return null;
}
