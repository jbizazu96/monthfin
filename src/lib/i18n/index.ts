import { useCallback, useSyncExternalStore } from 'react';

import { setDateLanguage, setMoneyLanguage } from '@/lib/money';
import type { Language } from '@/types';

import { en } from './en';
import { fr } from './fr';
import type { Plural, TextKey, TextParams, Texts } from './types';

export type { Plural, TextKey, TextParams, Texts } from './types';

/**
 * MonthFin's languages: English and French. The app follows the phone's language unless the
 * person picked one in Your account (users/{uid}.language).
 *
 * In a component: `const t = useT();` then `t('common.save')`. It re-renders when the
 * language changes. Outside components (logic.ts, notifications): call `t` directly.
 */

const TEXTS: Record<Language, Texts> = { en, fr };

let phone: Language = 'en';
let picked: Language | null = null;
/** Tapped on the sign-in screen, before there's an account to save it to. */
let start: Language | null = null;
/** The last pick on this phone (deviceLanguage.ts): used while nobody is logged in. */
let remembered: Language | null = null;
const listeners = new Set<() => void>();

/** The language the app shows now. */
export function currentLanguage(): Language {
  return picked ?? start ?? remembered ?? phone;
}

/** The phone's own language, whatever the person picked (Language page: "Same as my phone"). */
export function phoneLanguage(): Language {
  return phone;
}

/** The phone's language, as MonthFin supports it: French for any French, otherwise English. */
export function languageOf(code: string | null | undefined): Language {
  return code?.toLowerCase().startsWith('fr') ? 'fr' : 'en';
}

function changed(update: () => void) {
  const before = currentLanguage();
  update();
  const now = currentLanguage();
  if (now === before) return;
  setMoneyLanguage(now);
  setDateLanguage(now);
  listeners.forEach((listener) => listener());
}

/** Called with the phone's language code ("fr", "en"...) at start and when it changes. */
export function setPhoneLanguage(code: string | null | undefined): void {
  changed(() => {
    phone = languageOf(code);
  });
}

/** The person's choice from Your account; null follows the phone. */
export function setPickedLanguage(language: Language | null): void {
  changed(() => {
    picked = language;
  });
}

/** English or Français on the sign-in screen; saved to the account once it exists. */
export function setStartLanguage(language: Language | null): void {
  changed(() => {
    start = language;
  });
}

/**
 * The last language picked on this phone (from the account or the sign-in screen); null
 * follows the phone. Kept after logging out, so the Log in screen stays in that language.
 */
export function setRememberedLanguage(language: Language | null): void {
  changed(() => {
    remembered = language;
  });
}

/** The sign-in screen's choice not saved to an account yet, or null. */
export function startLanguage(): Language | null {
  return start;
}

export function subscribeLanguage(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function lookup(texts: Texts, key: TextKey): string | Plural {
  let node: unknown = texts;
  for (const part of key.split('.')) node = (node as Record<string, unknown>)[part];
  return node as string | Plural;
}

/** The text for a key in the current language, with `{name}` places filled in. */
export function t(key: TextKey, params: TextParams = {}): string {
  const language = currentLanguage();
  const found = lookup(TEXTS[language], key);
  let text: string;
  if (typeof found === 'string') {
    text = found;
  } else {
    // English: 1 day, 0 days. French: 0 jour, 1 jour, 2 jours. (Our own rule: Hermes, the
    // phone's JavaScript engine, has no Intl.PluralRules.)
    const count = Math.abs(Number(params.count ?? 0));
    const one = language === 'fr' ? count < 2 : count === 1;
    text = one ? found.one : found.other;
  }
  const filled = text.replace(/\{(\w+)\}/g, (place, name: string) =>
    name in params ? String(params[name]) : place,
  );
  // French puts a space before ? ! : and ;. A non-breaking one, so the mark never starts a line.
  return language === 'fr' ? filled.replace(/ ([?!:;])/g, '\u00a0$1') : filled;
}

/**
 * A name that owns something: "Alex’s" in English; "d’Alex" or "de Jordan" in French, which
 * goes after the thing ("Budget d’Alex"). Texts place it with a `{whose}` param.
 */
export function possessive(name: string): string {
  if (currentLanguage() === 'en') return `${name}’s`;
  return /^[aeiouyhàâäéèêëîïôöûü]/i.test(name) ? `d’${name}` : `de ${name}`;
}

/** The current language; re-renders the component when it changes. */
export function useLanguage(): Language {
  return useSyncExternalStore(subscribeLanguage, currentLanguage, currentLanguage);
}

/** `t` for components: re-renders them when the language changes. */
export function useT(): typeof t {
  const language = useLanguage();
  // A new function per language, so memoized children re-render too.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useCallback((key: TextKey, params?: TextParams) => t(key, params), [language]);
}
