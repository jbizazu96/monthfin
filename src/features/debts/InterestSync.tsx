import { useEffect } from 'react';

import { saveInterest, useAccounts, useBalanceEntries } from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import { missingInterest } from '@/lib/money';

/** Interest already sent from this phone, so a busy screen doesn't send it again. */
const sent = new Set<string>();

/**
 * Renders nothing. Mounted by the tabs: when a month is over, adds the estimated interest of
 * each debt with a rate (Josue's request), so "left to pay" stays close to the bank's.
 */
export function InterestSync({ hid, uid }: { hid: string; uid: string }): null {
  const today = useToday();
  const accounts = useAccounts(hid);
  const entries = useBalanceEntries(hid);
  useEffect(() => {
    if (!accounts || !entries) return;
    for (const account of accounts) {
      const items = missingInterest(account, entries, today).filter((item) => !sent.has(item.id));
      if (items.length === 0) continue;
      for (const item of items) sent.add(item.id);
      void saveInterest(hid, uid, account.id, items);
    }
  }, [hid, uid, accounts, entries, today]);
  return null;
}
