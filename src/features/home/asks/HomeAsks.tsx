import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';

import { useTourBlocked, useTourFinished } from '@/features/tour/store';
import { useFeature } from '@/lib/appConfig';
import { showDialog } from '@/lib/dialog';
import { markHomeAsked, reportWriteError, useTourDone } from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import { t } from '@/lib/i18n';
import { useWriteLocked } from '@/lib/paywall';
import type { DateKey } from '@/types';

import { nextAsk } from './logic';
import { useWaitingAsks } from './useAskFirst';

/** Home settles first (its cards slide in, the payday popup may ask), then the popup opens. */
const OPEN_DELAY_MS = 1500;
/** The popup fades out before a page or the share menu opens (iPhone can't show both). */
const AFTER_POPUP_MS = 350;

/** The day a popup last showed since the app started: one per opening, one a day at most. */
let shownOn: DateKey | null = null;

/**
 * Home's popups (Josue's rule): the check-in, "Is Rent a monthly bill?", inviting the partner
 * and the year in review ask here first, with a button to do it now and Later. After Later the
 * card stays on Home. One popup per app opening; the others wait for the next one. Not while
 * the payday popup or the first-open tour is up, and not without a plan (read only).
 */
export function HomeAsks({ uid }: { uid: string }) {
  const today = useToday();
  const next = nextAsk(useWaitingAsks());
  const focused = useIsFocused();
  const blocked = useTourBlocked();
  const locked = useWriteLocked();
  const tourOn = useFeature('tour');
  const tourDone = useTourDone(uid);
  const tourFinished = useTourFinished(uid);
  const tourPending = tourOn && (tourDone === undefined || (tourDone === null && !tourFinished));

  const ready = focused && !blocked && !locked && !tourPending;
  useEffect(() => {
    if (!ready || !next || shownOn === today) return;
    const timer = setTimeout(() => {
      const ask = next.read();
      if (!ask || shownOn === today) return;
      shownOn = today;
      // Saved once answered, so a popup cut off by closing the app comes back.
      const answered = () => {
        markHomeAsked(uid, ask.key, today).catch(reportWriteError('markHomeAsked'));
      };
      showDialog({
        tone: 'question',
        title: ask.title,
        message: ask.message,
        confirm: {
          label: ask.confirmLabel,
          onPress: () => {
            answered();
            setTimeout(ask.onConfirm, AFTER_POPUP_MS);
          },
        },
        cancel: { label: t('home.later'), onPress: answered },
        dismissible: true,
      });
    }, OPEN_DELAY_MS);
    return () => clearTimeout(timer);
  }, [ready, next, today, uid]);
  return null;
}
