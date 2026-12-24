import type { Language } from '@/types';

/** A short message for everyone, set on the admin dashboard, shown on Home. */
export interface AppNotice {
  en: string;
  fr: string;
  tone: 'info' | 'warning';
}

/** Coach's switches from the admin dashboard: on or resting, and today's question limit (1-30). */
export interface CoachSwitch {
  on: boolean;
  dailyLimit: number;
}

/** `config/app`, set on the admin dashboard: the oldest app version allowed, a notice, Coach. */
export interface AppConfig {
  minVersion: string | null;
  notice: AppNotice | null;
  coach: CoachSwitch;
}

/** The most questions a day the dashboard can allow (what MonthFin Pro offers). */
const COACH_LIMIT_MAX = 30;

export const NO_APP_CONFIG: AppConfig = {
  minVersion: null,
  notice: null,
  coach: { on: true, dailyLimit: COACH_LIMIT_MAX },
};

const VERSION = /^\d{1,4}(\.\d{1,4}){0,2}$/;

/** The document as the app can trust it: anything odd is left out. */
export function parseAppConfig(data: unknown): AppConfig {
  const d = (data ?? {}) as { minVersion?: unknown; notice?: unknown; coach?: unknown };
  const minVersion =
    typeof d.minVersion === 'string' && VERSION.test(d.minVersion) ? d.minVersion : null;
  const n = d.notice as { en?: unknown; fr?: unknown; tone?: unknown } | null | undefined;
  const notice =
    n && typeof n.en === 'string' && typeof n.fr === 'string' && n.en.trim() && n.fr.trim()
      ? { en: n.en.trim(), fr: n.fr.trim(), tone: n.tone === 'warning' ? 'warning' : 'info' }
      : null;
  const c = (d.coach ?? {}) as { on?: unknown; dailyLimit?: unknown };
  const limit = Number(c.dailyLimit);
  const coach = {
    on: c.on !== false,
    dailyLimit:
      Number.isInteger(limit) && limit >= 1 && limit <= COACH_LIMIT_MAX ? limit : COACH_LIMIT_MAX,
  };
  return { minVersion, notice: notice as AppNotice | null, coach };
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
