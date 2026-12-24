import { useEffect } from 'react';

import { useSession } from '@/lib/session';

import { setPurchasesUser } from './index';

/**
 * Keeps RevenueCat signed in as the person signed in to MonthFin (their uid is RevenueCat's user
 * id), so a purchase belongs to the account, not the phone. Renders nothing; sits inside
 * SessionProvider in the root layout.
 */
export function PurchasesSync() {
  const { user } = useSession();
  const uid = user?.uid ?? null;
  useEffect(() => {
    setPurchasesUser(uid);
  }, [uid]);
  return null;
}
