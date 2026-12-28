import { router, useIsFocused } from 'expo-router';
import { useEffect } from 'react';

import { useTourBlocked, useTourFinished } from '@/features/tour/store';
import { useFeature } from '@/lib/appConfig';
import {
  markCheckinAutoOpened,
  reportWriteError,
  useCheckinAutoOpened,
  useCheckinsSettled,
  useMonths,
  useTourDone,
} from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import { useWriteLocked } from '@/lib/paywall';

import { autoOpenCheckinFor } from './logic';

/** Home settles first (its cards slide in, the payday popup may ask), then the check-in opens. */
const OPEN_DELAY_MS = 1500;

/**
 * The first time Home opens from the 1st to the 5th, last month's check-in opens by itself
 * (Josue's rule), unless someone in the household already did it or kept its plan. Once per
 * person and month; "Later" there asks whether to keep last month's plan. Not while the payday
 * popup or the first-open tour is up (the tour goes first), and not without a plan (read only).
 */
export function CheckinAutoOpen({ uid, hid }: { uid: string; hid: string }) {
  const today = useToday();
  const settled = useCheckinsSettled(hid);
  const months = useMonths(hid);
  const openedFor = useCheckinAutoOpened(uid);
  const focused = useIsFocused();
  const blocked = useTourBlocked();
  const locked = useWriteLocked();
  const tourOn = useFeature('tour');
  const tourDone = useTourDone(uid);
  const tourFinished = useTourFinished(uid);
  const tourPending = tourOn && (tourDone === undefined || (tourDone === null && !tourFinished));

  const month =
    settled && months && openedFor !== undefined
      ? autoOpenCheckinFor(today, settled, months, openedFor)
      : null;
  const ready = !!month && focused && !blocked && !locked && !tourPending;
  useEffect(() => {
    if (!ready || !month) return;
    const timer = setTimeout(() => {
      markCheckinAutoOpened(uid, month).catch(reportWriteError('markCheckinAutoOpened'));
      router.push({ pathname: '/checkin/recap', params: { month } });
    }, OPEN_DELAY_MS);
    return () => clearTimeout(timer);
  }, [ready, month, uid]);
  return null;
}
