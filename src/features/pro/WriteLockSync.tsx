import { useEffect } from 'react';

import { canWrite, SUBSCRIPTIONS_LIVE } from '@/lib/plans';
import { setWriteLocked } from '@/lib/paywall';
import { storeReady } from '@/lib/purchases';

import { useProAccess } from './useProAccess';

/**
 * Keeps the read-only lock in step with the person's plan (Josue's rule: after the free trial,
 * no plan means look but don't change). Open while loading, and on a phone whose store isn't
 * set up yet (nothing could be bought there). Mounted in the tabs layout.
 */
export function WriteLockSync() {
  const access = useProAccess();
  const locked = !!access && !canWrite(access, SUBSCRIPTIONS_LIVE && storeReady());
  useEffect(() => {
    setWriteLocked(locked);
  }, [locked]);
  useEffect(() => () => setWriteLocked(false), []);
  return null;
}
