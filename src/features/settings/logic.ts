import type { Cents, Entry, EntryType, ReminderSettings } from '@/types';

// Pure helpers for Profile and its settings screens (Milestone 12).

/** The first this many spending categories are the quick buttons in Quick add. */
export const QUICK_COUNT = 4;

/** "8:00 PM" for 20:00. */
export function timeLabel(hour: number, minute: number): string {
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** What Profile shows next to "Reminders". */
export function remindersSummary(settings: ReminderSettings): string {
  if (settings.daily) return `Daily, ${timeLabel(settings.dailyHour, settings.dailyMinute)}`;
  const on =
    settings.bills ||
    settings.checkin ||
    settings.paydays ||
    settings.budgetAlerts ||
    settings.partner;
  return on ? 'On' : 'Off';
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
  if (hours <= 0) return 'Expired';
  return `Works for ${hours} more ${hours === 1 ? 'hour' : 'hours'}`;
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

const PLAN_NAMES: Record<string, string> = { solo: 'Just me', couple: 'Couple' };

const planName = (audience: string | undefined) =>
  PLAN_NAMES[audience ?? 'couple'] ?? PLAN_NAMES.couple;
const peopleWord = (n: number) => (n === 1 ? '1 person' : `${n} people`);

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
      name: PLAN_NAMES[id],
      size: peopleWord(limit),
      tooSmall: people > limit,
    };
  });
}

/** Why the picked plan can't be saved, or null. */
export function planProblem(id: PlanId, people: number): string | null {
  const limit = MEMBER_LIMITS[id];
  if (people <= limit) return null;
  return `${PLAN_NAMES[id]} holds ${peopleWord(limit)}, and your household has ${people}. Remove someone first.`;
}

/**
 * "Couple · 2 of 2 people", for the Invite page. A household set up before the limits can
 * have more people than its type holds: "Just me · 2 people (holds 1)".
 */
export function planLine(audience: string | undefined, people: number): string {
  const limit = memberLimit(audience);
  if (people > limit) return `${planName(audience)} · ${peopleWord(people)} (holds ${limit})`;
  return `${planName(audience)} · ${people} of ${peopleWord(limit)}`;
}

/** The title over a full household's blurred code. */
export function fullTitle(audience: string | undefined, people: number): string {
  return audience === 'solo' && people <= 1
    ? 'This budget is just for you'
    : 'Your household is full';
}

/** Why a full household has no code, by type. */
export function fullMessage(audience: string | undefined, people: number): string {
  const limit = memberLimit(audience);
  if (people > limit)
    return `A “${planName(audience)}” budget holds ${peopleWord(limit)}, and yours already has ${people}, so there’s no code to share.`;
  if (audience === 'solo')
    return 'This budget is set up for just you, so there’s no code to share.';
  return 'A couple’s budget is for 2 people, and you’re both in, so there’s no code to share.';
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

/** The text sent with "Send invite". */
export function inviteMessage(fromName: string, code: string): string {
  return `${fromName} invited you to share a budget on MonthFin. Get the app, create an account, choose "I have an invite code" and enter ${code}. The code works for 48 hours.`;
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

const TYPE_LABELS: Record<EntryType, string> = {
  expense: 'Expense',
  income: 'Income',
  debt_payment: 'Debt payment',
  savings_deposit: 'Savings deposit',
  savings_withdrawal: 'Savings withdrawal',
  new_debt: 'New debt',
  adjustment: 'Adjustment',
};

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
  const header = ['Date', 'Type', 'Amount', 'Category', 'Account', 'Logged by', 'Note'];
  const rows = [...entries]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((entry) => [
      entry.date,
      TYPE_LABELS[entry.type],
      csvAmount(entry.amountCents),
      entry.categoryId ? (names.categories[entry.categoryId]?.name ?? '') : '',
      entry.accountId ? (names.accounts[entry.accountId]?.name ?? '') : '',
      names.members[entry.memberId]?.name ?? 'Former member',
      entry.note ?? '',
    ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** "monthfin-entries-2026-12-17.csv" */
export function csvFileName(today: string): string {
  return `monthfin-entries-${today}.csv`;
}
