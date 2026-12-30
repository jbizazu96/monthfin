import type { Cents, Entry, MonthKey, MonthSummary, ReminderSettings } from '@/types';
import { currentLanguage, t, type TextKey } from '@/lib/i18n';

// Pure helpers for Profile and its settings screens (Milestone 12).

/** The first this many spending categories are the quick buttons in Quick add. */
export const QUICK_COUNT = 4;

/** "8:00 PM" for 20:00 ("20 h" in French). */
export function timeLabel(hour: number, minute: number): string {
  // France uses the 24-hour clock, written "20 h" or "20 h 30" (a no-break space before h).
  if (currentLanguage() === 'fr') {
    return minute === 0
      ? `${hour}\u00a0h`
      : `${hour}\u00a0h\u00a0${String(minute).padStart(2, '0')}`;
  }
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** What Profile shows next to "Reminders". */
export function remindersSummary(settings: ReminderSettings): string {
  if (settings.daily) {
    return t('profile.remindersDaily', {
      time: timeLabel(settings.dailyHour, settings.dailyMinute),
    });
  }
  const on =
    settings.bills ||
    settings.checkin ||
    settings.paydays ||
    settings.budgetAlerts ||
    settings.partner;
  return t(on ? 'profile.on' : 'profile.off');
}

/** Times offered for the daily check (evenings mostly, when the day's spending is done). */
export const DAILY_TIMES: { hour: number; minute: number }[] = [
  { hour: 12, minute: 0 },
  { hour: 18, minute: 0 },
  { hour: 19, minute: 0 },
  { hour: 20, minute: 0 },
  { hour: 21, minute: 0 },
  { hour: 22, minute: 0 },
];

/** Move one item up (-1) or down (+1); unchanged at the ends. */
export function move<T>(list: T[], index: number, step: -1 | 1): T[] {
  const to = index + step;
  if (index < 0 || index >= list.length || to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

/** "Works for 48 hours", "Works for 1 more hour", or "Expired". */
export function inviteTimeLeft(expiresAtMs: number, nowMs: number): string {
  const hours = Math.ceil((expiresAtMs - nowMs) / 3_600_000);
  if (hours <= 0) return t('invite.expired');
  return t('invite.worksFor', { count: hours });
}

export const CODE_LENGTH = 6;

/**
 * How many people each household type holds (Josue's rule): "Just me" 1, a couple 2. Family is
 * no longer offered. The same numbers as the functions (functions/src/logic.ts), which enforce
 * them.
 */
export const MEMBER_LIMITS = { solo: 1, couple: 2 } as const;

export function memberLimit(audience: string | undefined): number {
  return audience === 'solo' ? MEMBER_LIMITS.solo : MEMBER_LIMITS.couple;
}

const PLAN_NAMES: Record<string, TextKey> = { solo: 'invite.justMe', couple: 'invite.couple' };

const planName = (audience: string | undefined) =>
  t(PLAN_NAMES[audience ?? 'couple'] ?? PLAN_NAMES.couple);
const peopleWord = (n: number) => t('invite.people', { count: n });

/**
 * Payment for a bigger plan (Josue's plan: through RevenueCat, like Coach Pro). Off until
 * RevenueCat is in: until then the owner switches plans for free.
 */
export const PLAN_PAYMENTS = false;

export const PLAN_IDS = ['solo', 'couple'] as const;
export type PlanId = (typeof PLAN_IDS)[number];

export interface PlanChoice {
  id: PlanId;
  name: string;
  /** "1 person", "2 people". */
  size: string;
  /** Too small for the people already in the household. */
  tooSmall: boolean;
}

/** The plans in the Change plan sheet, smallest first. */
export function planChoices(people: number): PlanChoice[] {
  return PLAN_IDS.map((id) => {
    const limit = MEMBER_LIMITS[id];
    return {
      id,
      name: planName(id),
      size: peopleWord(limit),
      tooSmall: people > limit,
    };
  });
}

/** Why the picked plan can't be saved, or null. */
export function planProblem(id: PlanId, people: number): string | null {
  const limit = MEMBER_LIMITS[id];
  if (people <= limit) return null;
  return t('invite.planProblem', {
    plan: planName(id),
    people: peopleWord(limit),
    count: people,
  });
}

/**
 * "Couple · 2 of 2 people", for the Invite page. A household set up before the limits can
 * have more people than its type holds: "Just me · 2 people (holds 1)".
 */
export function planLine(audience: string | undefined, people: number): string {
  const limit = memberLimit(audience);
  if (people > limit) {
    return t('invite.planOver', { plan: planName(audience), people: peopleWord(people), limit });
  }
  return t('invite.planLine', {
    plan: planName(audience),
    count: people,
    people: peopleWord(limit),
  });
}

/** The title over a full household's blurred code. */
export function fullTitle(audience: string | undefined, people: number): string {
  return audience === 'solo' && people <= 1 ? t('invite.justForYou') : t('invite.full');
}

/** Why a full household has no code, by type. */
export function fullMessage(audience: string | undefined, people: number): string {
  const limit = memberLimit(audience);
  if (people > limit)
    return t('invite.fullOver', {
      plan: planName(audience),
      people: peopleWord(limit),
      count: people,
    });
  if (audience === 'solo') return t('invite.fullSolo');
  return t('invite.fullCouple');
}

/** What the Invite page shows: the code (owner, with room), or why there's none. */
export type InviteState = 'code' | 'not-owner' | 'full' | 'needs-couple';

export function inviteState(
  household: { ownerId: string; memberIds: string[]; audience?: string },
  uid: string,
  /** Whether the owner pays for MonthFin Pro Couple; null while subscriptions aren't live. */
  couplePaid: boolean | null = null,
): InviteState {
  if (household.ownerId !== uid) return 'not-owner';
  if (couplePaid !== null) {
    if (household.memberIds.length >= MEMBER_LIMITS.couple) return 'full';
    return couplePaid ? 'code' : 'needs-couple';
  }
  if (household.memberIds.length >= memberLimit(household.audience)) return 'full';
  return 'code';
}

/** The invite link the partner taps (monthfin.app, build 16): opens Join with the code typed in. */
export function inviteLink(code: string): string {
  return `https://monthfin.app/join/${code}`;
}

/** The text sent with "Send invite". */
export function inviteMessage(fromName: string, code: string): string {
  return t('invite.message', { name: fromName, code });
}

/**
 * Typed or pasted code: capitals and the allowed characters only, at most 6. An older invite
 * showed the code as "MF-7KQ2PX", so a pasted "MF-" in front is dropped; "MF" alone is kept,
 * because a real code can start with those letters.
 */
export function cleanTypedCode(typed: string): string {
  let code = typed.toUpperCase().replace(/[\s-]/g, '');
  if (code.length > CODE_LENGTH && code.startsWith('MF')) code = code.slice(2);
  return code.replace(/[^23456789ABCDEFGHJKMNPQRSTUVWXYZ]/g, '').slice(0, CODE_LENGTH);
}

/** One CSV cell: quoted when it has a comma, quote or new line; quotes doubled. */
export function csvCell(value: string): string {
  // A leading = + - @ could run as a formula in a spreadsheet; a ' in front keeps it text.
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Cents as a plain number for spreadsheets: 245000 -> "2450.00", -1500 -> "-15.00". */
export function csvAmount(cents: Cents): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

export interface CsvNames {
  categories: Record<string, { name: string }>;
  accounts: Record<string, { name: string }>;
  members: Record<string, { name: string }>;
}

/** Every entry as a CSV file (oldest first), with names instead of ids. */
export function entriesCsv(entries: Entry[], names: CsvNames): string {
  const header = (
    ['date', 'type', 'amount', 'category', 'account', 'loggedBy', 'note'] as const
  ).map((key) => t(`csv.${key}`));
  const rows = [...entries]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((entry) => [
      entry.date,
      t(`csv.${entry.type}`),
      csvAmount(entry.amountCents),
      entry.categoryId ? (names.categories[entry.categoryId]?.name ?? '') : '',
      entry.accountId ? (names.accounts[entry.accountId]?.name ?? '') : '',
      names.members[entry.memberId]?.name ?? t('csv.formerMember'),
      entry.note ?? '',
    ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** "monthfin-entries-2026-12-17.csv" */
export function csvFileName(today: string): string {
  return `monthfin-entries-${today}.csv`;
}

/** How many entries there are and the first and last month with any, from the month totals. */
export function exportSummary(months: Record<MonthKey, MonthSummary>): {
  count: number;
  first: MonthKey | null;
  last: MonthKey | null;
} {
  const used = Object.keys(months)
    .filter((key) => (months[key]?.entryCount ?? 0) > 0)
    .sort();
  const count = used.reduce((sum, key) => sum + (months[key]?.entryCount ?? 0), 0);
  return { count, first: used[0] ?? null, last: used[used.length - 1] ?? null };
}
