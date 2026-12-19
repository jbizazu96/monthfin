// Pure rules for invites and joining (no Firebase here), so they can be tested on their own.

/** Letters and digits that can't be mixed up when read aloud or typed (no 0/O, 1/I/L). */
export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_LENGTH = 6;
/** How long an invite code works. */
export const INVITE_HOURS = 48;
/**
 * How many people each household type holds (Josue's rule): "Just me" 1, a couple 2. Family
 * is no longer offered (MonthFin Pro); an old 'family' household holds 2 like a couple. Once
 * it's full there are no more codes. Same numbers in src/features/settings/logic.ts.
 */
export const MEMBER_LIMITS = { solo: 1, couple: 2 } as const;
/** The most any household can hold (a couple). */
export const MAX_MEMBERS = MEMBER_LIMITS.couple;

/** How many people a household can have. Anything but "Just me" counts as a couple. */
export function memberLimit(audience: string | undefined): number {
  return audience === 'solo' ? MEMBER_LIMITS.solo : MEMBER_LIMITS.couple;
}

/** Whether the household has room for one more person. */
export function hasRoom(household: Pick<HouseholdDoc, 'memberIds' | 'audience'>): boolean {
  return household.memberIds.length < memberLimit(household.audience);
}

export type InviteProblem = 'not-owner' | 'needs-couple' | 'full';

/**
 * Why this person can't get an invite code, or null. Only the owner invites (Josue's rule).
 * `paysForCouple`: whether the owner pays for MonthFin Pro Couple, which inviting needs; null
 * while subscriptions aren't live (then the household type alone decides).
 */
export function inviteProblem(
  household: HouseholdDoc,
  uid: string,
  paysForCouple: boolean | null = null,
): InviteProblem | null {
  if (household.ownerId !== uid) return 'not-owner';
  if (paysForCouple === false) return 'needs-couple';
  if (paysForCouple) return household.memberIds.length < MEMBER_LIMITS.couple ? null : 'full';
  if (!hasRoom(household)) return 'full';
  return null;
}

export const INVITE_MESSAGES: Record<InviteProblem, string> = {
  'not-owner': 'Only the person who set up the household can invite people.',
  'needs-couple': 'Inviting your partner comes with MonthFin Pro Couple.',
  full: 'Your household is full, so there’s no code to share.',
};

export type RemoveProblem = 'not-owner' | 'is-owner' | 'not-member';

/** Why `uid` can't remove `memberId`: only the owner removes, and never themselves. */
export function removeProblem(
  household: HouseholdDoc,
  uid: string,
  memberId: string,
): RemoveProblem | null {
  if (household.ownerId !== uid) return 'not-owner';
  if (memberId === household.ownerId) return 'is-owner';
  if (!household.memberIds.includes(memberId)) return 'not-member';
  return null;
}

/**
 * The note left on a removed person's profile (users/{uid}.removedFrom), so their app can say
 * what happened: which household, and who to ask for a new code. Names only, never amounts.
 */
export function removedNote(household: HouseholdDoc): { householdName: string; ownerName: string } {
  const clip = (text: string | undefined, fallback: string) =>
    (text ?? '').trim().slice(0, 60) || fallback;
  return {
    householdName: clip(household.name, 'your shared budget'),
    ownerName: clip(household.members[household.ownerId]?.name, 'The owner'),
  };
}

export const REMOVE_MESSAGES: Record<RemoveProblem, string> = {
  'not-owner': 'Only the person who set up the household can remove people.',
  'is-owner': 'The person who set up the household can’t be removed.',
  'not-member': 'That person isn’t in this household anymore.',
};

/**
 * A new invite code like "7KQ2PX". 6 characters from 31 gives about 887 million codes, so
 * guessing one in its 48 hours is not practical. `random` returns whole numbers 0..max-1.
 */
export function makeCode(random: (max: number) => number): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[random(CODE_ALPHABET.length)];
  return code;
}

/**
 * What someone typed, as a code: capitals, no spaces or dashes. Older invites showed
 * "MF-7KQ2PX", so "MF" in front of 6 more characters is dropped; a 6-character code that
 * itself starts with "MF" stays as it is.
 */
export function normalizeCode(typed: unknown): string | null {
  if (typeof typed !== 'string') return null;
  let code = typed.toUpperCase().replace(/[\s-]/g, '');
  if (code.length === CODE_LENGTH + 2 && code.startsWith('MF')) code = code.slice(2);
  if (code.length !== CODE_LENGTH) return null;
  for (const char of code) if (!CODE_ALPHABET.includes(char)) return null;
  return code;
}

/** A first name to show in the household: trimmed, 1 to 60 characters. */
export function cleanName(typed: unknown): string | null {
  if (typeof typed !== 'string') return null;
  const name = typed.trim().replace(/\s+/g, ' ');
  return name.length >= 1 && name.length <= 60 ? name : null;
}

export interface InviteDoc {
  householdId: string;
  createdBy: string;
  expiresAtMs: number;
}

export interface HouseholdDoc {
  /** The household's name ("Josue's household"). */
  name?: string;
  ownerId: string;
  memberIds: string[];
  members: Record<string, { name: string; role: string }>;
  /** 'solo' | 'couple' (an old 'family' holds 2 like a couple). */
  audience?: string;
}

export type JoinProblem =
  | 'not-found'
  | 'expired'
  | 'already-member'
  | 'has-household'
  | 'household-full'
  | 'too-many-tries';

/** Why someone can't join with this invite, or null when they can. */
export function joinProblem(input: {
  uid: string;
  nowMs: number;
  invite: InviteDoc | null;
  household: HouseholdDoc | null;
  /** The household the person already belongs to, if any. */
  currentHouseholdId: string | null;
  /** Whether that household still exists with them in it. */
  currentHouseholdActive: boolean;
}): JoinProblem | null {
  const { uid, nowMs, invite, household, currentHouseholdId, currentHouseholdActive } = input;
  if (!invite || !household) return 'not-found';
  if (invite.expiresAtMs <= nowMs) return 'expired';
  if (household.memberIds.includes(uid)) return 'already-member';
  if (currentHouseholdId && currentHouseholdActive) return 'has-household';
  if (!hasRoom(household)) return 'household-full';
  return null;
}

export const JOIN_MESSAGES: Record<JoinProblem, string> = {
  'not-found': 'That code doesn’t match an invite. Check it and try again.',
  expired: 'That code has expired. Ask for a new one from Profile → Household members.',
  'already-member': 'You’re already in this household.',
  'has-household':
    'You already have your own household. To join this one, delete your account first or use a different account.',
  'household-full': 'This household is full.',
  'too-many-tries':
    'Too many codes that didn’t work. Wait an hour, then try again with the code from your invite.',
};

/** Wrong invite codes allowed per account before a pause (Josue's choice: 3). */
export const MAX_JOIN_TRIES = 3;
/** How long joining is paused after too many wrong codes. */
export const JOIN_PAUSE_MS = 60 * 60 * 1000;

/** joinAttempts/{uid}: this person's wrong invite codes. Written only by joinHousehold. */
export interface JoinAttempts {
  wrong: number;
  lockedUntilMs: number;
}

export function asJoinAttempts(data: Record<string, unknown> | undefined): JoinAttempts {
  const wrong = typeof data?.wrong === 'number' && data.wrong > 0 ? Math.floor(data.wrong) : 0;
  const locked = typeof data?.lockedUntilMs === 'number' ? data.lockedUntilMs : 0;
  return { wrong, lockedUntilMs: locked };
}

/** Whether joining is paused right now. */
export function joinLocked(attempts: JoinAttempts, nowMs: number): boolean {
  return attempts.lockedUntilMs > nowMs;
}

/** Only a code that doesn't work counts as a wrong try (not "you already have a household"). */
export function countsAsWrong(problem: JoinProblem | null): boolean {
  return problem === 'not-found' || problem === 'expired';
}

/** After a wrong code: one more, and the 3rd pauses joining for an hour (and starts over). */
export function addWrongTry(attempts: JoinAttempts, nowMs: number): JoinAttempts {
  const wrong =
    attempts.lockedUntilMs > 0 && attempts.lockedUntilMs <= nowMs ? 1 : attempts.wrong + 1;
  if (wrong >= MAX_JOIN_TRIES) return { wrong: 0, lockedUntilMs: nowMs + JOIN_PAUSE_MS };
  return { wrong, lockedUntilMs: attempts.lockedUntilMs > nowMs ? attempts.lockedUntilMs : 0 };
}

export interface LeavePlan {
  /** Delete the whole household and everything in it (they were the only member). */
  deleteHousehold: boolean;
  memberIds: string[];
  /** The owner after they leave (unchanged unless the owner leaves). */
  ownerId: string;
}

/** What happens to a household when someone deletes their account. */
export function leavePlan(household: HouseholdDoc, uid: string): LeavePlan {
  const memberIds = household.memberIds.filter((id) => id !== uid);
  if (memberIds.length === 0)
    return { deleteHousehold: true, memberIds, ownerId: household.ownerId };
  const ownerId = household.ownerId === uid ? memberIds[0] : household.ownerId;
  return { deleteHousehold: false, memberIds, ownerId };
}

/** One person's partner-activity choices (from users/{uid}/private/reminders). */
export interface PartnerPrefs {
  partner: boolean;
  partnerMinCents: number;
  quiet: boolean;
  quietStartHour: number;
  quietEndHour: number;
  timeZone: string;
}

export function asPartnerPrefs(data: Record<string, unknown> | undefined): PartnerPrefs | null {
  if (!data) return null;
  const num = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return {
    partner: data.partner === true,
    partnerMinCents: num(data.partnerMinCents, 10000),
    quiet: data.quiet !== false,
    quietStartHour: num(data.quietStartHour, 22),
    quietEndHour: num(data.quietEndHour, 7),
    timeZone: typeof data.timeZone === 'string' ? data.timeZone : '',
  };
}

/** The hour (0-23) right now where this person is. Unknown time zones use US Central. */
export function localHour(nowMs: number, timeZone: string): number {
  const read = (zone: string) =>
    Number(
      new Intl.DateTimeFormat('en-US', {
        hour: 'numeric',
        hourCycle: 'h23',
        timeZone: zone,
      }).format(new Date(nowMs)),
    );
  try {
    return read(timeZone || 'America/Chicago');
  } catch {
    return read('America/Chicago');
  }
}

function quietNow(prefs: PartnerPrefs, hour: number): boolean {
  const { quietStartHour: start, quietEndHour: end } = prefs;
  if (!prefs.quiet || start === end) return false;
  return start < end ? hour >= start && hour < end : hour >= start || hour < end;
}

/**
 * Whether one household member hears about an entry: only someone else's expense, at or
 * above the amount they chose, with partner activity on, and not during their quiet hours.
 */
export function shouldTellPartner(
  entry: { type: unknown; amountCents: unknown; memberId: unknown },
  uid: string,
  prefs: PartnerPrefs | null,
  nowMs: number,
): boolean {
  if (!prefs?.partner || entry.memberId === uid || entry.type !== 'expense') return false;
  if (typeof entry.amountCents !== 'number' || entry.amountCents < prefs.partnerMinCents) {
    return false;
  }
  return !quietNow(prefs, localHour(nowMs, prefs.timeZone));
}

/** The push text. No amount and no category: it goes through Apple's and Google's servers. */
export function partnerMessage(name: string): { title: string; body: string } {
  return {
    title: `${name || 'Your partner'} logged a big expense`,
    body: 'Open MonthFin to see it.',
  };
}
