import { paywallInstead } from '@/lib/paywall';
import { setDoc, writeBatch, type WriteBatch } from '@react-native-firebase/firestore';

import { toDateKey } from '@/lib/money';
import { EMPTY_STREAK, logDay, type Streak } from '@/lib/streak';

import { auth, db } from './app';
import { refs } from './paths';

// The signed-in person's streak, kept fresh by useStreak (mounted in the tabs). Entry saves
// read it here, so every place that logs an entry also moves the streak, in the same batch.
let known: { uid: string; streak: Streak } | null = null;

export function rememberStreak(uid: string, streak: Streak | null): void {
  // Don't go back to an older value while our own write is still on its way.
  if (
    known?.uid === uid &&
    streak &&
    (streak.lastLoggedOn ?? '') < (known.streak.lastLoggedOn ?? '')
  ) {
    return;
  }
  known = { uid, streak: streak ?? EMPTY_STREAK };
}

export function forgetStreak(): void {
  known = null;
}

/**
 * Add "this person logged today" to a batch, when the entry is theirs and today isn't
 * counted yet. Entries logged for someone else don't move anyone's streak.
 */
export function addStreakToBatch(batch: WriteBatch, memberId: string): void {
  if (!known || known.uid !== memberId) return;
  const before = known.streak;
  const after = logDay(before, toDateKey(new Date()));
  if (after === before) return;
  batch.set(refs.streak(memberId), after);
  known = { uid: memberId, streak: after };
}

/** "Nothing spent today": keeps the streak on a day with nothing to log. Not awaited. */
export function logNothingSpent(uid: string): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  const batch = writeBatch(db);
  addStreakToBatch(batch, uid);
  return batch.commit();
}

/** Remember badges as seen, so each is celebrated once. Not awaited. */
export function saveEarnedWins(uid: string, earned: Record<string, string>): Promise<void> {
  // Signing out or switching accounts: the tabs can still be on screen for a moment, and the
  // write would only be refused.
  if (auth.currentUser?.uid !== uid) return Promise.resolve();
  return setDoc(refs.wins(uid), { earned }, { merge: true });
}
