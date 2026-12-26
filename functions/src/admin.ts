// The admin dashboard's rules (admin.monthfin.com). Josue's rules: admins are added by hand in
// Firebase (an Authentication user plus a document in `admins/{uid}`), nobody signs up online,
// and admins never see anyone's money: only counts and account status. Pure functions, tested in
// admin.test.ts; the callable functions in index.ts use them.

import { createHash } from 'node:crypto';

import { COACH_MODELS, coachModelInfo } from './coach';

export type AdminRole = 'owner' | 'support';

export interface Admin {
  role: AdminRole;
  /** The daily summary and alert emails: on or off (missing = the role's default). */
  digest?: boolean;
}

/** An `admins/{uid}` document, or null when it isn't a valid admin. */
export function asAdmin(data: unknown): Admin | null {
  const d = data as { role?: unknown; digest?: unknown } | undefined;
  const role = d?.role;
  if (role !== 'owner' && role !== 'support') return null;
  return typeof d?.digest === 'boolean' ? { role, digest: d.digest } : { role };
}

/** Who gets the daily summary and alerts: the owner unless turned off, support only if on. */
export function wantsAdminEmails(admin: Admin): boolean {
  return admin.digest ?? admin.role === 'owner';
}

/**
 * Every admin function needs a login that passed the second step (an authenticator app code).
 * Only `adminMe` answers without it, so the dashboard can show the setup.
 */
export const ADMIN_TWO_STEP_REQUIRED = true;

/** True when the ID token's login used a second factor (Firebase's `sign_in_second_factor`). */
export function passedTwoStep(token: unknown): boolean {
  const firebase = (token as { firebase?: { sign_in_second_factor?: unknown } } | undefined)
    ?.firebase;
  return typeof firebase?.sign_in_second_factor === 'string';
}

/** What an admin can do to one person's account from Support. */
export const ADMIN_ACTIONS = [
  'sendVerify',
  'sendReset',
  'clearJoinLock',
  'disable',
  'enable',
  'deleteAccount',
  'resetTwoStep',
  'clearEmailBlock',
  'resetCoachFree',
  'signOutEverywhere',
  'givePro',
  'takeBackPro',
] as const;
export type AdminAction = (typeof ADMIN_ACTIONS)[number];

export function isAdminAction(value: unknown): value is AdminAction {
  return ADMIN_ACTIONS.includes(value as AdminAction);
}

/**
 * Actions only the owner can take: pausing or deleting an account, resetting an admin's login,
 * and giving or taking back MonthFin Pro.
 */
const OWNER_ONLY: AdminAction[] = [
  'disable',
  'enable',
  'deleteAccount',
  'resetTwoStep',
  'givePro',
  'takeBackPro',
];

/** Support sends emails and clears locks; the owner does everything. */
export function canDo(role: AdminRole, action: AdminAction): boolean {
  return role === 'owner' || !OWNER_ONLY.includes(action);
}

/** The UTC day of a time, "2026-12-23": stats are kept per UTC day. */
export function dayKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** The `count` UTC days ending with the day of `nowMs`, oldest first. */
export function lastDays(nowMs: number, count: number): string[] {
  const day = 24 * 60 * 60 * 1000;
  return Array.from({ length: count }, (_, i) => dayKey(nowMs - (count - 1 - i) * day));
}

/** How many of `times` fall on each of `days` (sign-ups per day). */
export function countByDay(times: number[], days: string[]): { day: string; count: number }[] {
  const counts = new Map(days.map((d) => [d, 0]));
  for (const ms of times) {
    const key = dayKey(ms);
    if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return days.map((day) => ({ day, count: counts.get(day) ?? 0 }));
}

/** Counts of each value, biggest first: { English: 12, French: 3 }. */
export function tally(values: string[]): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** Tokens one model used in a day (from `adminStats/{day}.coach.models`). */
export interface ModelTokens {
  questions: number;
  input: number;
  cacheRead: number;
  cacheWrite: number;
  output: number;
}

/** What Coach's answers cost in dollars, from the tokens counted. Unknown models count as $0. */
export function coachCost(models: Record<string, Partial<ModelTokens>>): number {
  let dollars = 0;
  for (const [model, t] of Object.entries(models)) {
    const price = coachModelInfo(model);
    if (!price) continue;
    dollars +=
      ((t.input ?? 0) * price.input +
        (t.cacheRead ?? 0) * (price.cacheRead ?? price.input * 0.1) +
        (t.cacheWrite ?? 0) * price.input * 1.25 +
        (t.output ?? 0) * price.output) /
      1e6;
  }
  return Math.round(dollars * 10000) / 10000;
}

/** "claude-haiku-5-5" -> "Haiku 5.5", for the dashboard. */
export function modelName(model: string): string {
  return coachModelInfo(model)?.name.replace(/^Claude /, '') ?? model;
}

/** How a person logs in, from Firebase Auth's provider ids. */
export function loginMethods(providerIds: string[]): string[] {
  const names: Record<string, string> = {
    password: 'Email and password',
    'apple.com': 'Apple',
    'google.com': 'Google',
  };
  return providerIds.map((id) => names[id] ?? id);
}

/** An email typed into the Support search: trimmed and lowercased, or null if it isn't one. */
export function searchEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254 ? email : null;
}

// ---------- Scheduled jobs: are they running? ----------

export type JobName =
  | 'paydayEmails'
  | 'checkinEmails'
  | 'coupleEndings'
  | 'cleanCoachChats'
  | 'adminAlerts'
  | 'adminDigest';

export interface JobInfo {
  name: JobName;
  label: string;
  /** How often it runs, for the dashboard. */
  schedule: string;
  everyMinutes: number;
  /** Runs only on these days of the month (UTC); quiet on the others. */
  onlyDays?: number[];
}

/** The scheduled functions the dashboard watches (index.ts records each run in `adminJobs`). */
export const JOBS: JobInfo[] = [
  { name: 'paydayEmails', label: 'Payday emails', schedule: 'Every hour', everyMinutes: 60 },
  {
    name: 'checkinEmails',
    label: 'Check-in emails',
    schedule: 'Every hour on the 28th and 29th',
    everyMinutes: 60,
    onlyDays: [28, 29],
  },
  {
    name: 'coupleEndings',
    label: 'Couple plan endings',
    schedule: 'Every morning',
    everyMinutes: 1440,
  },
  {
    name: 'cleanCoachChats',
    label: 'Old Coach chats cleanup',
    schedule: 'Every night',
    everyMinutes: 1440,
  },
  { name: 'adminAlerts', label: 'Admin alerts', schedule: 'Every hour', everyMinutes: 60 },
  {
    name: 'adminDigest',
    label: 'Daily summary email',
    schedule: 'Every morning',
    everyMinutes: 1440,
  },
];

/** What `adminJobs/{name}` remembers about a job's last run. */
export interface JobRun {
  lastRunMs: number;
  lastOk: boolean;
}

export type JobStatus = 'ok' | 'late' | 'failed' | 'waiting';

const MINUTE = 60 * 1000;

/**
 * A job is late when it hasn't run for 1.5 times its interval plus 15 minutes (a little slack
 * for slow runs). A job that only runs on some days is checked from the start of those days.
 */
export function jobStatus(job: JobInfo, run: JobRun | null, nowMs: number): JobStatus {
  if (run && !run.lastOk) return 'failed';
  const allowed = job.everyMinutes * 1.5 * MINUTE + 15 * MINUTE;
  let since = run?.lastRunMs ?? null;
  if (job.onlyDays) {
    const now = new Date(nowMs);
    const first = Math.min(...job.onlyDays);
    if (!job.onlyDays.includes(now.getUTCDate())) return run ? 'ok' : 'waiting';
    const windowStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), first);
    since = Math.max(since ?? windowStart, windowStart);
  }
  if (since === null) return 'waiting';
  return nowMs - since > allowed ? 'late' : 'ok';
}

// ---------- Where people drop off ----------

/** One person, as the funnel needs them: dates and yes/no only. */
export interface FunnelPerson {
  createdMs: number;
  confirmed: boolean;
  onboarded: boolean;
  /** Their streak's last logged day ("2026-12-20", their own time), or null if never. */
  lastLoggedOn: string | null;
}

export interface FunnelStep {
  name: string;
  count: number;
}

export interface FunnelWeek {
  /** The Monday the week starts (UTC). */
  week: string;
  signedUp: number;
  confirmed: number;
  onboarded: number;
  logged: number;
  active: number;
}

const DAY = 24 * MINUTE * 60;

/** The Monday (UTC) of the week a time falls in. */
export function weekStart(ms: number): string {
  const d = new Date(ms);
  const back = (d.getUTCDay() + 6) % 7;
  return dayKey(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - back));
}

/**
 * Sign-up to "still logging": each step counts people who reached it, and by sign-up week
 * (the last `weeks` weeks, newest first). "Active" is logging in the last 7 days.
 */
export function funnel(people: FunnelPerson[], nowMs: number, weeks = 8) {
  const recent = dayKey(nowMs - 7 * DAY);
  const isActive = (p: FunnelPerson) => p.lastLoggedOn !== null && p.lastLoggedOn >= recent;
  const steps: FunnelStep[] = [
    { name: 'Signed up', count: people.length },
    { name: 'Confirmed their email', count: people.filter((p) => p.confirmed).length },
    { name: 'Finished onboarding', count: people.filter((p) => p.onboarded).length },
    { name: 'Logged something', count: people.filter((p) => p.lastLoggedOn !== null).length },
    { name: 'Logged in the last 7 days', count: people.filter(isActive).length },
  ];
  const old = people.filter((p) => p.createdMs <= nowMs - 28 * DAY);
  const stillLogging = { of: old.length, count: old.filter(isActive).length };

  const thisWeek = weekStart(nowMs);
  const starts = Array.from({ length: weeks }, (_, i) =>
    weekStart(Date.parse(`${thisWeek}T12:00:00Z`) - i * 7 * DAY),
  );
  const byWeek = new Map<string, FunnelWeek>(
    starts.map((week) => [
      week,
      { week, signedUp: 0, confirmed: 0, onboarded: 0, logged: 0, active: 0 },
    ]),
  );
  for (const p of people) {
    const row = byWeek.get(weekStart(p.createdMs));
    if (!row) continue;
    row.signedUp += 1;
    if (p.confirmed) row.confirmed += 1;
    if (p.onboarded) row.onboarded += 1;
    if (p.lastLoggedOn !== null) row.logged += 1;
    if (isActive(p)) row.active += 1;
  }
  return { steps, stillLogging, weeks: starts.map((w) => byWeek.get(w) as FunnelWeek) };
}

// ---------- Alerts ----------

export interface AlertInput {
  /** Unexpected server errors today, by function. */
  serverErrors?: { name: string; count: number }[];
  /** Hours since the newest Firestore backup; null when there is none (only checked when on). */
  backupAgeHours?: number | null;
  backupsOn?: boolean;
  coachCost: number;
  coachCostLimit: number;
  coachQuestions: number;
  coachFailures: number;
  emailsSent: number;
  emailsFailed: number;
  jobs: { label: string; status: JobStatus }[];
  /** App crashes today ("Something went wrong" shown), by phone and app version. */
  crashes?: { name: string; count: number }[];
}

export interface Alert {
  /** Sent once a day per key. */
  key: string;
  text: string;
}

/** App crashes in a day (every phone) before an alert. */
export const CRASH_ALERT = 5;

/** Unexpected server errors in a day (all functions) before an alert. */
export const SERVER_ERROR_ALERT = 10;
/** Backups run daily; a newest backup older than this is late. */
export const BACKUP_LATE_HOURS = 36;

/** Coach's daily cost alert starts at this many dollars until the owner sets another. */
export const DEFAULT_COACH_COST_LIMIT = 5;

/** What's wrong today, worth an email right away. Small numbers never alert. */
export function alertsFor(input: AlertInput): Alert[] {
  const alerts: Alert[] = [];
  if (input.coachCostLimit > 0 && input.coachCost >= input.coachCostLimit) {
    alerts.push({
      key: 'coach-cost',
      text: `Coach has cost $${input.coachCost.toFixed(2)} today, over your $${input.coachCostLimit} limit.`,
    });
  }
  const tries = input.coachQuestions + input.coachFailures;
  if (input.coachFailures >= 5 && input.coachFailures / tries >= 0.2) {
    alerts.push({
      key: 'coach-failures',
      text: `Coach couldn't answer ${input.coachFailures} of ${tries} questions today.`,
    });
  }
  const emails = input.emailsSent + input.emailsFailed;
  if (input.emailsFailed >= 5 && input.emailsFailed / emails >= 0.1) {
    alerts.push({
      key: 'email-failures',
      text: `${input.emailsFailed} of ${emails} emails failed to send today.`,
    });
  }
  const crashes = input.crashes ?? [];
  const crashCount = crashes.reduce((sum, c) => sum + c.count, 0);
  if (crashCount >= CRASH_ALERT) {
    const top = [...crashes].sort((a, b) => b.count - a.count)[0];
    alerts.push({
      key: 'app-crashes',
      text: `The app showed “Something went wrong” ${crashCount} times today, most on ${top.name} (${top.count}).`,
    });
  }
  const errors = input.serverErrors ?? [];
  const errorCount = errors.reduce((sum, e) => sum + e.count, 0);
  if (errorCount >= SERVER_ERROR_ALERT) {
    const top = [...errors].sort((a, b) => b.count - a.count)[0];
    alerts.push({
      key: 'server-errors',
      text: `${errorCount} server errors today, most in ${top.name} (${top.count}).`,
    });
  }
  if (
    input.backupsOn &&
    (input.backupAgeHours == null || input.backupAgeHours > BACKUP_LATE_HOURS)
  ) {
    alerts.push({
      key: 'backup-late',
      text:
        input.backupAgeHours == null
          ? 'There is no Firestore backup yet.'
          : `The newest Firestore backup is ${Math.round(input.backupAgeHours)} hours old.`,
    });
  }
  for (const job of input.jobs) {
    if (job.status === 'failed') {
      alerts.push({ key: `job-failed-${job.label}`, text: `${job.label}: the last run failed.` });
    } else if (job.status === 'late') {
      alerts.push({ key: `job-late-${job.label}`, text: `${job.label}: hasn't run on time.` });
    }
  }
  return alerts;
}

// ---------- Logins ----------

/** "Chrome on macOS" from a browser's user agent, for the login log. */
export function browserName(userAgent: unknown): string {
  const ua = typeof userAgent === 'string' ? userAgent : '';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Firefox\//.test(ua)
      ? 'Firefox'
      : /Chrome\//.test(ua) || /CriOS\//.test(ua)
        ? 'Chrome'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'A browser';
  const system = /iPhone|iPad/.test(ua)
    ? 'iPhone or iPad'
    : /Android/.test(ua)
      ? 'Android'
      : /Mac OS X|Macintosh/.test(ua)
        ? 'macOS'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Linux/.test(ua)
            ? 'Linux'
            : '';
  return system ? `${browser} on ${system}` : browser;
}

// ---------- App version and phone ----------

/** `users/{uid}.device` as the app saves it, or null. */
export function deviceLabel(device: unknown): { app: string; phone: string } | null {
  const d = device as { app?: unknown; platform?: unknown; os?: unknown; model?: unknown };
  if (!d || typeof d.app !== 'string') return null;
  const system = d.platform === 'ios' ? 'iOS' : d.platform === 'android' ? 'Android' : '';
  const os = typeof d.os === 'string' && d.os ? `${system} ${d.os}`.trim() : system;
  const model = typeof d.model === 'string' ? d.model : '';
  return { app: d.app, phone: [model, os && `(${os})`].filter(Boolean).join(' ') || 'Unknown' };
}

// ---------- App settings from the dashboard: minimum version, notice ----------

/** "1.2.0", "1.2" or "2": numbers and dots only, as app.json's version. */
export function isVersion(value: unknown): value is string {
  return typeof value === 'string' && /^\d{1,4}(\.\d{1,4}){0,2}$/.test(value);
}

export type NoticeTone = 'info' | 'warning';

export interface AppNotice {
  en: string;
  fr: string;
  tone: NoticeTone;
}

/** `config/app`, read by every phone: the oldest version allowed, and a notice on Home. */
export interface AppConfig {
  minVersion: string | null;
  notice: AppNotice | null;
}

/**
 * Coach's switches from the dashboard: on or resting (`config/app.coach`, read by phones), a
 * daily limit that can only go below the 30 Pro offers, and notes (facts) Coach reads with
 * every question (`adminSettings/coach`, server only).
 */
export interface CoachSettings {
  on: boolean;
  dailyLimit: number;
  /** MonthFin Essential's Coach questions (30 a month by default; can be a day). */
  freeLimit: number;
  freePeriod: 'month' | 'day';
  /** MonthFin Pro's Coach questions a month (120 by default; each partner on Couple). */
  proLimit: number;
  notes: string;
  /** Coach's model for MonthFin Essential and for MonthFin Pro (any of COACH_MODEL_LIST). */
  freeModel: string;
  proModel: string;
}

export const COACH_LIMIT_MAX = 30;
/** The most free questions the dashboard allows (never more than MonthFin Pro's day). */
export const COACH_FREE_MAX = 30;
/** The most MonthFin Pro questions a month the dashboard allows. */
export const COACH_PRO_MAX = 300;
export const COACH_SETTINGS_DEFAULT: CoachSettings = {
  on: true,
  dailyLimit: COACH_LIMIT_MAX,
  freeLimit: 30,
  freePeriod: 'month',
  proLimit: 120,
  notes: '',
  freeModel: COACH_MODELS.free,
  proModel: COACH_MODELS.pro,
};

const wholeIn = (value: unknown, max: number): number | null => {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= max ? n : null;
};

/**
 * Parts of the app the dashboard can turn off for everyone (`config/app.features`, every key
 * stored as true or false). Keep in step with FEATURE_KEYS in src/lib/appConfig/logic.ts.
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

/** Every feature on or off: only an explicit false turns one off. */
export function cleanFeatures(input: unknown): Record<FeatureKey, boolean> {
  const d = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  return Object.fromEntries(FEATURE_KEYS.map((key) => [key, d[key] !== false])) as Record<
    FeatureKey,
    boolean
  >;
}

/** The Coach settings typed on the dashboard, checked; or what's wrong, as a sentence. */
export function cleanCoachSettings(input: unknown, notesMax: number): CoachSettings | string {
  const d = (input ?? {}) as {
    on?: unknown;
    dailyLimit?: unknown;
    freeLimit?: unknown;
    freePeriod?: unknown;
    proLimit?: unknown;
    notes?: unknown;
    freeModel?: unknown;
    proModel?: unknown;
  };
  const limit = wholeIn(d.dailyLimit, COACH_LIMIT_MAX);
  if (limit === null) {
    return `The daily limit is a whole number from 1 to ${COACH_LIMIT_MAX}.`;
  }
  const freeLimit = wholeIn(d.freeLimit, COACH_FREE_MAX);
  if (freeLimit === null) {
    return `MonthFin Essential's questions are a whole number from 1 to ${COACH_FREE_MAX}.`;
  }
  if (d.freePeriod !== 'month' && d.freePeriod !== 'day') {
    return 'Pick whether the questions come back each month or each day.';
  }
  const proLimit = wholeIn(d.proLimit, COACH_PRO_MAX);
  if (proLimit === null) {
    return `MonthFin Pro's questions a month are a whole number from 1 to ${COACH_PRO_MAX}.`;
  }
  const notes = typeof d.notes === 'string' ? d.notes.trim() : '';
  if (notes.length > notesMax) return `Keep the notes under ${notesMax} characters.`;
  const freeModel = coachModelInfo(d.freeModel)?.id;
  const proModel = coachModelInfo(d.proModel)?.id;
  if (!freeModel || !proModel) {
    return 'Pick a Claude model for MonthFin Essential and for MonthFin Pro.';
  }
  return {
    on: d.on !== false,
    dailyLimit: limit,
    freeLimit,
    freePeriod: d.freePeriod,
    proLimit,
    notes,
    freeModel,
    proModel,
  };
}

/**
 * What's stored, read safely: `config/app` (on, limits) and `adminSettings/coach` (notes and the
 * models). Anything odd falls back to the defaults.
 */
export function readCoachSettings(app: unknown, stored: unknown): CoachSettings {
  const c =
    (
      (app ?? {}) as {
        coach?: {
          on?: unknown;
          dailyLimit?: unknown;
          freeLimit?: unknown;
          freePeriod?: unknown;
          proLimit?: unknown;
        };
      }
    ).coach ?? {};
  const s = (stored ?? {}) as { notes?: unknown; freeModel?: unknown; proModel?: unknown };
  return {
    on: c.on !== false,
    dailyLimit: wholeIn(c.dailyLimit, COACH_LIMIT_MAX) ?? COACH_LIMIT_MAX,
    freeLimit: wholeIn(c.freeLimit, COACH_FREE_MAX) ?? COACH_SETTINGS_DEFAULT.freeLimit,
    freePeriod: c.freePeriod === 'day' ? 'day' : 'month',
    proLimit: wholeIn(c.proLimit, COACH_PRO_MAX) ?? COACH_SETTINGS_DEFAULT.proLimit,
    notes: typeof s.notes === 'string' ? s.notes.trim() : '',
    freeModel: coachModelInfo(s.freeModel)?.id ?? COACH_MODELS.free,
    proModel: coachModelInfo(s.proModel)?.id ?? COACH_MODELS.pro,
  };
}

export const NOTICE_MAX = 200;

/** The settings typed on the dashboard, checked; or what's wrong, as a sentence. */
export function cleanAppConfig(input: unknown): AppConfig | string {
  const d = (input ?? {}) as { minVersion?: unknown; notice?: unknown };
  const minVersion =
    d.minVersion === null || d.minVersion === '' || d.minVersion === undefined
      ? null
      : isVersion(d.minVersion)
        ? d.minVersion
        : undefined;
  if (minVersion === undefined) return 'Type a version like 1.2.0, or leave it empty.';
  if (d.notice === null || d.notice === undefined) return { minVersion, notice: null };
  const n = d.notice as { en?: unknown; fr?: unknown; tone?: unknown };
  const en = typeof n.en === 'string' ? n.en.trim() : '';
  const fr = typeof n.fr === 'string' ? n.fr.trim() : '';
  if (!en || !fr) return 'Type the notice in English and in French.';
  if (en.length > NOTICE_MAX || fr.length > NOTICE_MAX) {
    return `Keep the notice under ${NOTICE_MAX} characters.`;
  }
  const tone: NoticeTone = n.tone === 'warning' ? 'warning' : 'info';
  return { minVersion, notice: { en, fr, tone } };
}

// ---------- Feedback from the app ----------

export const FEEDBACK_KINDS = ['problem', 'idea', 'other'] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];
export const FEEDBACK_MAX = 1000;

/** MonthFin Pro list prices in cents (USD, before the store's share), for the revenue estimate. */
export const PRO_PRICE_CENTS = {
  basic: { monthly: 399, yearly: 2999 },
  single: { monthly: 599, yearly: 4499 },
  couple: { monthly: 799, yearly: 5999 },
} as const;

/** One `subscriptions/{uid}` record as the dashboard reads it. */
export interface SubscriptionRow {
  plan: 'basic' | 'single' | 'couple';
  billing: 'monthly' | 'yearly';
  expiresOn: string;
  willRenew: boolean;
  /** A store test purchase (TestFlight, sandbox): left out of every count but `tests`. */
  sandbox: boolean;
  /** Given by the team (no money): counted in `given` only while it runs. */
  given?: boolean;
  /** In the store's 2-week free trial: counted in `trials`, not in revenue. */
  trial?: boolean;
}

export interface SubscriptionOverview {
  active: number;
  basic: number;
  single: number;
  couple: number;
  monthly: number;
  yearly: number;
  /** Active and set to renew. */
  renewing: number;
  /** Active but cancelled: it ends on its last day. */
  cancelled: number;
  /** Cancelled ones whose last day is within 7 days. */
  endingSoon: number;
  /** Ended within the last 30 days. */
  endedRecently: number;
  /** Active plans at list price, as a month (a yearly plan counts a twelfth). */
  monthlyRevenueCents: number;
  /** Store test purchases, not counted above. */
  tests: number;
  /** Plans the team gave that are still running, not counted above. */
  given: number;
  /** In the free trial now (counted in active and by plan, not in revenue). */
  trials: number;
}

/** Counts for the Subscriptions page. `today` is 'YYYY-MM-DD' (UTC). */
export function subscriptionOverview(rows: SubscriptionRow[], today: string): SubscriptionOverview {
  const inDays = (days: number) => {
    const date = new Date(`${today}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  };
  const soon = inDays(7);
  const monthAgo = inDays(-30);
  const out: SubscriptionOverview = {
    active: 0,
    basic: 0,
    single: 0,
    couple: 0,
    monthly: 0,
    yearly: 0,
    renewing: 0,
    cancelled: 0,
    endingSoon: 0,
    endedRecently: 0,
    monthlyRevenueCents: 0,
    tests: 0,
    given: 0,
    trials: 0,
  };
  for (const row of rows) {
    if (row.sandbox) {
      out.tests += 1;
      continue;
    }
    if (row.given) {
      if (row.expiresOn >= today) out.given += 1;
      continue;
    }
    if (row.expiresOn < today) {
      if (row.expiresOn >= monthAgo) out.endedRecently += 1;
      continue;
    }
    out.active += 1;
    out[row.plan] += 1;
    out[row.billing] += 1;
    if (row.willRenew) out.renewing += 1;
    else {
      out.cancelled += 1;
      if (row.expiresOn <= soon) out.endingSoon += 1;
    }
    if (row.trial) {
      out.trials += 1;
      continue;
    }
    const price = PRO_PRICE_CENTS[row.plan][row.billing];
    out.monthlyRevenueCents += row.billing === 'yearly' ? price / 12 : price;
  }
  out.monthlyRevenueCents = Math.round(out.monthlyRevenueCents);
  return out;
}

/** RevenueCat event types counted per day (anything else is ignored). */
export const SUBSCRIPTION_EVENTS = [
  'INITIAL_PURCHASE',
  'RENEWAL',
  'CANCELLATION',
  'UNCANCELLATION',
  'EXPIRATION',
  'BILLING_ISSUE',
  'PRODUCT_CHANGE',
] as const;

/** The day's counter key for a RevenueCat event, or null when it isn't one we count. */
export function subscriptionEventKey(type: unknown): string | null {
  return typeof type === 'string' && (SUBSCRIPTION_EVENTS as readonly string[]).includes(type)
    ? type
    : null;
}

/** One person in Support's "All people" list: account status only, never money. */
export interface UserRow {
  uid: string;
  email: string;
  createdAt: string | null;
  lastLogin: string | null;
  confirmed: boolean;
  onboarded: boolean;
  paused: boolean;
  /** Their own plan today (a trial shows as trial); a partner on a Couple plan shows none. */
  plan: 'trial' | 'basic' | 'single' | 'couple' | null;
  language: 'English' | 'French' | null;
}

/** A person's row from their login, profile fields and MonthFin Pro record. */
export function userRow(
  user: {
    uid: string;
    email?: string;
    emailVerified: boolean;
    disabled: boolean;
    metadata: { creationTime?: string; lastSignInTime?: string };
  },
  profile: { onboardedAt?: unknown; language?: unknown; phoneLanguage?: unknown } | undefined,
  plan: { plan?: unknown; expiresOn?: unknown; sandbox?: unknown; trial?: unknown } | undefined,
  today: string,
): UserRow {
  const active =
    typeof plan?.expiresOn === 'string' && plan.expiresOn >= today && plan.sandbox !== true;
  const kind = plan?.plan === 'basic' || plan?.plan === 'couple' ? plan.plan : 'single';
  const language = profile?.language ?? profile?.phoneLanguage;
  const toIso = (value?: string) => (value ? new Date(value).toISOString() : null);
  return {
    uid: user.uid,
    email: user.email ?? '',
    createdAt: toIso(user.metadata.creationTime),
    lastLogin: toIso(user.metadata.lastSignInTime),
    confirmed: user.emailVerified,
    onboarded: !!profile?.onboardedAt,
    paused: user.disabled,
    plan: !active ? null : plan?.trial === true ? 'trial' : kind,
    language: language === 'fr' ? 'French' : language === 'en' ? 'English' : null,
  };
}

// ---------- Emails: history per person, and pausing a kind for everyone ----------

/** Emails the owner can stop for everyone from the App page (the reminder and notice ones). */
export const PAUSABLE_EMAILS = ['payday', 'checkin', 'wins', 'welcome', 'member-joined'] as const;
export type PausableEmail = (typeof PAUSABLE_EMAILS)[number];

/** Every pausable kind true (paused) or false: only an explicit true pauses. */
export function cleanPausedEmails(input: unknown): Record<PausableEmail, boolean> {
  const d = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  return Object.fromEntries(PAUSABLE_EMAILS.map((kind) => [kind, d[kind] === true])) as Record<
    PausableEmail,
    boolean
  >;
}

/** What happened to one email: on its way, refused by Resend, held back for a block or a pause. */
export type EmailResult = 'sent' | 'failed' | 'blocked' | 'paused';

export interface EmailNote {
  kind: string;
  /** Milliseconds. */
  at: number;
  result: EmailResult;
}

/** How many emails Support sees per person, newest first. */
export const EMAIL_HISTORY_MAX = 30;

/** A stored email history, read safely (anything odd left out). */
export function emailNotes(history: unknown): EmailNote[] {
  return Array.isArray(history)
    ? history.filter(
        (n): n is EmailNote =>
          !!n && typeof n === 'object' && typeof (n as EmailNote).kind === 'string',
      )
    : [];
}

/** The person's email history with a new email on top, the oldest dropped past the limit. */
export function addEmailNote(history: unknown, note: EmailNote): EmailNote[] {
  return [note, ...emailNotes(history)].slice(0, EMAIL_HISTORY_MAX);
}

// ---------- App crashes and daily activity (counts only) ----------

/** "iPhone 1.0.3" for a crash count, or null for anything that isn't a phone and a version. */
export function crashKey(platform: unknown, version: unknown): string | null {
  if (platform !== 'ios' && platform !== 'android') return null;
  if (!isVersion(version)) return null;
  return `${platform === 'ios' ? 'iPhone' : 'Android'} ${version}`;
}

/**
 * A short stand-in for a uid in the daily "people who logged" list: counts distinct people
 * without keeping who they are.
 */
export function activityId(uid: string): string {
  return createHash('sha256').update(uid).digest('hex').slice(0, 16);
}

/** People who logged on a day: the day's ids, admins' left out. */
export function countLoggers(ids: unknown, adminIdsHashed: Set<string>): number {
  if (!Array.isArray(ids)) return 0;
  return new Set(ids.filter((id) => typeof id === 'string' && !adminIdsHashed.has(id))).size;
}
