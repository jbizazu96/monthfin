import { useEffect } from 'react';

import { deleteSavingsAccounts, readSavingsData, reportWriteError } from '@/lib/firebase';

import { orphanSavings } from './logic';

/**
 * Once per screen visit: remove savings accounts left behind by goals deleted before a goal
 * took its account with it (they showed as $0 rows in Debts and savings).
 */
export function useOrphanSavingsCleanup(hid: string): void {
  useEffect(() => {
    if (!hid) return;
    let active = true;
    readSavingsData(hid)
      .then(({ accounts, goals, recurring }) => {
        const orphans = orphanSavings(goals, accounts, recurring);
        if (!active || orphans.accountIds.length === 0) return;
        return deleteSavingsAccounts(hid, orphans.accountIds, orphans.recurringIds);
      })
      .catch(reportWriteError('cleanOrphanSavings'));
    return () => {
      active = false;
    };
  }, [hid]);
}
