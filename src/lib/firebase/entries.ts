import {
  increment,
  serverTimestamp,
  writeBatch,
  type WriteBatch,
} from '@react-native-firebase/firestore';

import { entryDelta, monthOfDateKey, type MonthDelta } from '@/lib/money';
import type { Entry } from '@/types';

import { db } from './app';
import { refs } from './paths';

// The one place entries are written. Every create (and later edit and delete) also updates
// households/{hid}/months/{YYYY-MM} in the SAME batch with increment(), so Home and Activity
// can read one small month document instead of every entry (CLAUDE.md "Month summary rule").

export type NewEntry = Pick<
  Entry,
  'type' | 'amountCents' | 'date' | 'categoryId' | 'accountId' | 'memberId' | 'note'
>;

/** A month delta as Firestore increments, leaving out zeros so the write stays small. */
export function monthIncrements(delta: MonthDelta): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const fields = [
    'incomeCents',
    'spentCents',
    'savedCents',
    'debtPaidCents',
    'newDebtCents',
    'entryCount',
  ] as const;
  for (const field of fields) {
    if (delta[field] !== 0) out[field] = increment(delta[field]);
  }
  const byCategory: Record<string, unknown> = {};
  for (const [id, cents] of Object.entries(delta.byCategory)) {
    if (cents !== 0) byCategory[id] = increment(cents);
  }
  if (Object.keys(byCategory).length > 0) out.byCategory = byCategory;
  return out;
}

/** Add "create this entry" to a batch: the entry and its month summary. Returns the entry id. */
export function addEntryToBatch(batch: WriteBatch, hid: string, entry: NewEntry): string {
  const month = monthOfDateKey(entry.date);
  const ref = refs.newEntry(hid);
  const data: Record<string, unknown> = {
    type: entry.type,
    amountCents: entry.amountCents,
    date: entry.date,
    month,
    memberId: entry.memberId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (entry.categoryId) data.categoryId = entry.categoryId;
  if (entry.accountId) data.accountId = entry.accountId;
  if (entry.note) data.note = entry.note.slice(0, 500);
  batch.set(ref, data);
  batch.set(
    refs.monthRaw(hid, month),
    monthIncrements(entryDelta({ ...entry, month })),
    // merge: creates the month doc the first time, and keeps byCategory's other keys.
    { merge: true },
  );
  return ref.id;
}

/** Create one entry. Not awaited by screens: it applies locally at once and syncs when online. */
export function createEntry(hid: string, entry: NewEntry): Promise<void> {
  const batch = writeBatch(db);
  addEntryToBatch(batch, hid, entry);
  return batch.commit();
}
