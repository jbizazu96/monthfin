import { useEffect } from 'react';

import { rememberStreak, reportWriteError, saveEarnedWins, useStreak } from '@/lib/firebase';
import { useFeature } from '@/lib/appConfig';
import { useToday } from '@/lib/hooks/useToday';
import { maybeAskForReview } from '@/lib/review';
import { showToast } from '@/lib/toast';

import { newWins } from './logic';
import { useWins } from './useWins';
import { t } from '@/lib/i18n';

/**
 * Renders nothing. Keeps this person's streak where entry saves can read it, and when a new
 * badge is earned (by anyone in the household's data, or this person's streak) shows a small
 * "New win" message once and remembers it.
 */
export function WinsWatcher({ hid, uid }: { hid: string; uid: string }): null {
  const today = useToday();
  const streak = useStreak(uid);
  const wins = useWins(hid, uid);
  // The store rating request can be turned off on the admin dashboard.
  const askReview = useFeature('storeReview');

  useEffect(() => {
    if (streak !== undefined) rememberStreak(uid, streak);
  }, [uid, streak]);

  const earnedKey = wins?.earned.map((w) => w.id).join('|');
  useEffect(() => {
    if (!wins) return;
    const { fresh, earned } = newWins(wins.earned, wins.record, today);
    // Nothing new and already saved: no write.
    if (wins.record && fresh.length === 0) return;
    saveEarnedWins(uid, earned).catch(reportWriteError('saveEarnedWins'));
    // Check-in badges are already celebrated on the check-in's Done screen.
    for (const win of fresh.filter((w) => !w.id.startsWith('checkin-'))) {
      showToast(t('wins.newWin', { title: win.title }), win.body);
    }
    // A happy moment (goal reached, debt paid off...): a good time to ask for a store rating.
    // Not on the first run, which only saves what was already true.
    if (wins.record && fresh.length > 0 && askReview) {
      maybeAskForReview(
        uid,
        fresh.map((w) => w.id),
        today,
      ).catch(() => undefined);
    }
    // Runs when the set of earned badges changes, not on every data update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, earnedKey, wins?.record === null, today]);

  return null;
}
