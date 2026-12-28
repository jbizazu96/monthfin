import { doc, serverTimestamp, setDoc } from '@react-native-firebase/firestore';

import type { InterestToAdd } from '@/lib/money';
import { t } from '@/lib/i18n';

import { db } from './app';
import { paths } from './paths';

/**
 * Save a debt's estimated interest for finished months (see `missingInterest`). Each month has
 * a fixed id, so the same month is never added twice: if another phone of the household saved
 * it first, this write is refused (an entry's `memberId` can't change) and nothing doubles.
 * Not part of the month's totals (interest isn't money spent; the payment was) and not a
 * logging streak day. Never awaited by screens; refusals are expected and stay quiet.
 */
export function saveInterest(
  hid: string,
  uid: string,
  accountId: string,
  items: InterestToAdd[],
): Promise<void> {
  return Promise.all(
    items.map((item) =>
      setDoc(doc(db, paths.sub(hid, 'entries'), item.id), {
        type: 'adjustment',
        amountCents: item.amountCents,
        date: item.date,
        month: item.month,
        accountId,
        memberId: uid,
        note: t('debt.interestNote'),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => undefined),
    ),
  ).then(() => undefined);
}
