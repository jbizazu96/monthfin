import { addDays, format, parseISO } from 'date-fns';

import type { DateKey } from '@/types';

/** "Not now" on the Home card hides it this long; sending an invite, for the code's 48 hours. */
export const NOT_NOW_DAYS = 7;
export const AFTER_SEND_DAYS = 2;

/** The day the Home card shows again, `days` after `today`. */
export function hideUntil(today: DateKey, days: number): DateKey {
  return format(addDays(parseISO(today), days), 'yyyy-MM-dd');
}

/**
 * Whether Home shows "Invite <partner>": the owner of a Couple budget that has only them, with
 * their own Pro Couple plan (the only plan that can invite), unless they put it off until a
 * later day.
 */
export function showPartnerInvite(args: {
  isOwner: boolean;
  audience: string | undefined;
  memberCount: number;
  couplePaid: boolean;
  hiddenUntil: DateKey | null;
  today: DateKey;
}): boolean {
  if (!args.isOwner || args.audience !== 'couple' || args.memberCount >= 2) return false;
  if (!args.couplePaid) return false;
  return !args.hiddenUntil || args.hiddenUntil <= args.today;
}
