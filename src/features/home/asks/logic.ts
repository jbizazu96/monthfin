import type { DateKey, MonthKey } from '@/types';

/** Home's popups, most important first: when several wait, this order decides. */
export const ASK_ORDER = ['checkin', 'invite', 'bill', 'year'] as const;
export type AskKind = (typeof ASK_ORDER)[number];

/** Popups this person answered: key -> day. null when it couldn't be read. */
export type AskedKeys = Record<string, DateKey> | null;

/**
 * Where one question stands. `wait`: still loading. `popup`: ask it in a popup first. `card`:
 * already answered (Later), so its card stays on Home. A list that can't be read counts as
 * answered: better a card than a popup that keeps coming back.
 */
export function askState(key: string, asked: AskedKeys | undefined): 'wait' | 'popup' | 'card' {
  if (asked === undefined) return 'wait';
  if (asked === null || Object.hasOwn(asked, key)) return 'card';
  return 'popup';
}

/** The popup to show next: the most important kind waiting. */
export function nextAsk<T extends { kind: AskKind }>(waiting: readonly T[]): T | null {
  for (const kind of ASK_ORDER) {
    const found = waiting.find((ask) => ask.kind === kind);
    if (found) return found;
  }
  return null;
}

/**
 * The check-in asks twice at most: once in the month's last days, and once more when that month
 * has ended (someone who said Later on the 28th is asked again in the new month).
 */
export function checkinAskKey(month: MonthKey, today: DateKey): string {
  return month < today.slice(0, 7) ? `checkin-${month}-ended` : `checkin-${month}`;
}
