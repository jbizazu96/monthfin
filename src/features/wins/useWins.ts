import {
  useAccounts,
  useBalanceEntries,
  useBudgets,
  useCheckins,
  useGoals,
  useMonths,
  useStreak,
  useWinsRecord,
} from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import { EMPTY_STREAK, liveStreak, type Streak } from '@/lib/streak';

import { earnedWins, lockedWins, sortByEarned, type Win, type WinsInput } from './logic';

export interface WinsState {
  streak: Streak;
  /** The streak to show today (0 once it has lapsed). */
  liveDays: number;
  /** Earned badges, newest first. */
  earned: Win[];
  locked: Win[];
  /** When each badge was first seen (null before wins were first saved). */
  record: Record<string, string> | null;
}

/** Everything about streaks and badges for this person; undefined while loading. */
export function useWins(hid: string, uid: string): WinsState | undefined {
  const today = useToday();
  const streak = useStreak(uid);
  const record = useWinsRecord(uid);
  const checkins = useCheckins(hid);
  const accounts = useAccounts(hid);
  const entries = useBalanceEntries(hid);
  const goals = useGoals(hid);
  const months = useMonths(hid);
  const budgets = useBudgets(hid);
  if (
    streak === undefined ||
    record === undefined ||
    !checkins ||
    !accounts ||
    !entries ||
    !goals ||
    !months ||
    !budgets
  ) {
    return undefined;
  }
  const mine = streak ?? EMPTY_STREAK;
  const input: WinsInput = {
    bestStreak: mine.best,
    checkins,
    accounts,
    entries,
    goals,
    months,
    budgets,
    currentMonth: today.slice(0, 7),
  };
  const wins = earnedWins(input);
  const earnedIds = new Set(wins.map((w) => w.id));
  return {
    streak: mine,
    liveDays: liveStreak(mine, today),
    earned: sortByEarned(wins, record?.earned ?? {}),
    locked: lockedWins(input, earnedIds),
    record: record ? record.earned : null,
  };
}
