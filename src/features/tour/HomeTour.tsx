import { router, useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';

import { useJumpToTop } from '@/components';
import { useCoachOn, useFeature } from '@/lib/appConfig';
import { markTourDone, reportWriteError, useTourDone } from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';

import { tourSteps } from './logic';
import { markTourFinished, useTourBlocked, useTourFinished, useTourRequest } from './store';
import { TourOverlay } from './TourOverlay';

/** Wait this long after Home shows, so its cards have slid in and can be measured. */
const START_DELAY_MS = 1200;

/**
 * On Home: plays the first-open tour once per person (Josue's request), when nothing else is on
 * screen (the payday popup goes first), or again from Profile → Help. Finishing or skipping saves
 * the day (`users/{uid}/private/tour`), so it doesn't come back on another phone.
 */
export function HomeTour({ uid, planAhead }: { uid: string; planAhead: boolean }) {
  const on = useFeature('tour');
  const done = useTourDone(uid);
  const finishedHere = useTourFinished(uid);
  const blocked = useTourBlocked();
  const { requested, started } = useTourRequest();
  const focused = useIsFocused();
  const jumpToTop = useJumpToTop();
  const coach = useCoachOn();
  const today = useToday();
  const [running, setRunning] = useState(false);

  const due = on && (requested || (done === null && !finishedHere));
  useEffect(() => {
    if (!due || running || !focused || blocked) return;
    const timer = setTimeout(() => {
      jumpToTop();
      started();
      setRunning(true);
    }, START_DELAY_MS);
    return () => clearTimeout(timer);
  }, [due, running, focused, blocked, jumpToTop, started]);

  if (!running) return null;
  const finish = () => {
    setRunning(false);
    markTourFinished(uid);
    if (done === null) markTourDone(uid, today).catch(reportWriteError('markTourDone'));
  };
  return (
    <TourOverlay
      steps={tourSteps({ coach, planAhead })}
      onFinish={finish}
      onLogFirst={() => {
        finish();
        router.push('/add');
      }}
    />
  );
}
