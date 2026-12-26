import {
  COACH_FREE_DEFAULT,
  COACH_FREE_MAX,
  COACH_PRO_MAX,
  COACH_PRO_QUESTIONS,
  type FreeRule,
} from '@/lib/coach/constants';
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
  /** MonthFin Essential's questions: how many, a month or a day. */
  free: FreeRule;
  /** MonthFin Pro's questions a month. */
  proLimit: number;
}

/**
 * Parts of the app the admin dashboard can turn off for everyone, if one misbehaves after a
 * release. Keep in step with FEATURE_KEYS in functions/src/admin.ts and the dashboard's list.
 */
export const FEATURE_KEYS = [
  'bigPurchase',
  'debtPlan',
  'loanCalculator',
  'payCalculator',
  'billHints',
  'paydayPopup',
  'yearReview',
  'monthReport',
  'storeReview',
  'tour',
] as const;
export type FeatureKey = (typeof FEATURE_KEYS)[number];

/** `config/app`, set on the admin dashboard: the oldest app version allowed, a notice, Coach. */
export interface AppConfig {
  minVersion: string | null;
  notice: AppNotice | null;
  coach: CoachSwitch;
  /** The parts turned off. Everything else is on (also before the settings load). */
  off: FeatureKey[];
}

/** The most questions a day the dashboard can allow (what MonthFin Pro offers). */
const COACH_LIMIT_MAX = 30;

export const NO_APP_CONFIG: AppConfig = {
  minVersion: null,
  notice: null,
  coach: {
    on: true,
    dailyLimit: COACH_LIMIT_MAX,
    free: COACH_FREE_DEFAULT,
    proLimit: COACH_PRO_QUESTIONS,
  },
  off: [],
};

const VERSION = /^\d{1,4}(\.\d{1,4}){0,2}$/;

/** The document as the app can trust it: anything odd is left out. */
export function parseAppConfig(data: unknown): AppConfig {
  const d = (data ?? {}) as {
    minVersion?: unknown;
    notice?: unknown;
    coach?: unknown;
    features?: unknown;
  };
  const minVersion =
    typeof d.minVersion === 'string' && VERSION.test(d.minVersion) ? d.minVersion : null;
  const n = d.notice as { en?: unknown; fr?: unknown; tone?: unknown } | null | undefined;
  const notice =
    n && typeof n.en === 'string' && typeof n.fr === 'string' && n.en.trim() && n.fr.trim()
      ? { en: n.en.trim(), fr: n.fr.trim(), tone: n.tone === 'warning' ? 'warning' : 'info' }
      : null;
  const c = (d.coach ?? {}) as {
    on?: unknown;
    dailyLimit?: unknown;
    freeLimit?: unknown;
    freePeriod?: unknown;
    proLimit?: unknown;
  };
  const limit = Number(c.dailyLimit);
  const freeLimit = Number(c.freeLimit);
  const proLimit = Number(c.proLimit);
  const coach: CoachSwitch = {
    on: c.on !== false,
    dailyLimit:
      Number.isInteger(limit) && limit >= 1 && limit <= COACH_LIMIT_MAX ? limit : COACH_LIMIT_MAX,
    free: {
      limit:
        Number.isInteger(freeLimit) && freeLimit >= 1 && freeLimit <= COACH_FREE_MAX
          ? freeLimit
          : COACH_FREE_DEFAULT.limit,
      period: c.freePeriod === 'day' ? 'day' : 'month',
    },
    proLimit:
      Number.isInteger(proLimit) && proLimit >= 1 && proLimit <= COACH_PRO_MAX
        ? proLimit
        : COACH_PRO_QUESTIONS,
  };
  // Only a feature stored as `false` is off: a missing or odd value keeps it on.
  const features = (d.features ?? {}) as Record<string, unknown>;
  const off = FEATURE_KEYS.filter((key) => features[key] === false);
  return { minVersion, notice: notice as AppNotice | null, coach, off };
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
