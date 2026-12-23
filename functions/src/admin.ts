// The admin dashboard's rules (admin.monthfin.com). Josue's rules: admins are added by hand in
// Firebase (an Authentication user plus a document in `admins/{uid}`), nobody signs up online,
// and admins never see anyone's money: only counts and account status. Pure functions, tested in
// admin.test.ts; the callable functions in index.ts use them.

export type AdminRole = 'owner' | 'support';

export interface Admin {
  role: AdminRole;
}

/** An `admins/{uid}` document, or null when it isn't a valid admin. */
export function asAdmin(data: unknown): Admin | null {
  const role = (data as { role?: unknown } | undefined)?.role;
  return role === 'owner' || role === 'support' ? { role } : null;
}

/** What an admin can do to one person's account from Support. */
export const ADMIN_ACTIONS = ['sendVerify', 'sendReset', 'clearJoinLock', 'deleteAccount'] as const;
export type AdminAction = (typeof ADMIN_ACTIONS)[number];

export function isAdminAction(value: unknown): value is AdminAction {
  return ADMIN_ACTIONS.includes(value as AdminAction);
}

/** Deleting an account is the owner's alone; support does the rest. */
export function canDo(role: AdminRole, action: AdminAction): boolean {
  return action === 'deleteAccount' ? role === 'owner' : true;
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

/** Dollars per million tokens: input, output. Cache reads cost 10% of input, writes 125%. */
const PRICES: Record<string, { input: number; output: number }> = {
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
  'claude-sonnet-5-5': { input: 2, output: 10 },
};

/** What Coach's answers cost in dollars, from the tokens counted. Unknown models count as $0. */
export function coachCost(models: Record<string, Partial<ModelTokens>>): number {
  let dollars = 0;
  for (const [model, t] of Object.entries(models)) {
    const price = PRICES[model];
    if (!price) continue;
    dollars +=
      ((t.input ?? 0) * price.input +
        (t.cacheRead ?? 0) * price.input * 0.1 +
        (t.cacheWrite ?? 0) * price.input * 1.25 +
        (t.output ?? 0) * price.output) /
      1e6;
  }
  return Math.round(dollars * 10000) / 10000;
}

/** "claude-haiku-5-5" -> "Haiku", for the dashboard. */
export function modelName(model: string): string {
  if (model.includes('haiku')) return 'Haiku';
  if (model.includes('sonnet')) return 'Sonnet';
  return model;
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
