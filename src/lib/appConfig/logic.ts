import type { Language } from '@/types';

/** A short message for everyone, set on the admin dashboard, shown on Home. */
export interface AppNotice {
  en: string;
  fr: string;
  tone: 'info' | 'warning';
}

/** `config/app`, set on the admin dashboard: the oldest app version allowed, and a notice. */
export interface AppConfig {
  minVersion: string | null;
  notice: AppNotice | null;
}

export const NO_APP_CONFIG: AppConfig = { minVersion: null, notice: null };

const VERSION = /^\d{1,4}(\.\d{1,4}){0,2}$/;

/** The document as the app can trust it: anything odd is left out. */
export function parseAppConfig(data: unknown): AppConfig {
  const d = (data ?? {}) as { minVersion?: unknown; notice?: unknown };
  const minVersion =
    typeof d.minVersion === 'string' && VERSION.test(d.minVersion) ? d.minVersion : null;
  const n = d.notice as { en?: unknown; fr?: unknown; tone?: unknown } | null | undefined;
  const notice =
    n && typeof n.en === 'string' && typeof n.fr === 'string' && n.en.trim() && n.fr.trim()
      ? { en: n.en.trim(), fr: n.fr.trim(), tone: n.tone === 'warning' ? 'warning' : 'info' }
      : null;
  return { minVersion, notice: notice as AppNotice | null };
}

function parts(version: string): number[] {
  const numbers = version.split('.').map((p) => Number(p) || 0);
  return [numbers[0] ?? 0, numbers[1] ?? 0, numbers[2] ?? 0];
}

/** True when `version` is older than `min` ("1.2" is "1.2.0"). No minimum: never older. */
export function isOlder(version: string | null | undefined, min: string | null): boolean {
  if (!min || !version || !VERSION.test(version)) return false;
  const a = parts(version);
  const b = parts(min);
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] < b[i];
  }
  return false;
}

/** The notice in the app's language. */
export function noticeText(notice: AppNotice, language: Language): string {
  return language === 'fr' ? notice.fr : notice.en;
}
