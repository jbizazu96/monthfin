import { paywallInstead } from '@/lib/paywall';
import {
  collection,
  deleteField,
  doc,
  increment,
  serverTimestamp,
  writeBatch,
  type WriteBatch,
} from '@react-native-firebase/firestore';

import { entryDelta, monthDeltasForChange, monthOfDateKey, type MonthDelta } from '@/lib/money';
import type { Cents, DateKey, Entry, MonthKey } from '@/types';

import { db } from './app';
import { paths, refs } from './paths';
import { addStreakToBatch } from './streak';

// The one place entries are written. Every create (and later edit and delete) also updates
// households/{hid}/months/{YYYY-MM} in the SAME batch with increment(), so Home and Activity
// can read one small month document instead of every entry (CLAUDE.md "Month summary rule").

export type NewEntry = Pick<
  Entry,
  'type' | 'amountCents' | 'date' | 'categoryId' | 'accountId' | 'memberId' | 'note' | 'recurringId'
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
    'carriedCents',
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
  if (entry.recurringId) data.recurringId = entry.recurringId;
  batch.set(ref, data);
  batch.set(
    refs.monthRaw(hid, month),
    monthIncrements(entryDelta({ ...entry, month })),
    // merge: creates the month doc the first time, and keeps byCategory's other keys.
    { merge: true },
  );
  // Logging keeps the person's streak going (only the first entry of the day changes it).
  addStreakToBatch(batch, entry.memberId);
  return ref.id;
}

/**
 * Put money toward a savings goal that has no savings account yet (goals made before goals
 * got one): create the account, link the goal to it, and save the entry, all in one batch.
 */
export function createEntryForNewGoalSavings(
  hid: string,
  goal: { id: string; name: string },
  entry: Omit<NewEntry, 'accountId'>,
): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  const batch = writeBatch(db);
  const account = doc(collection(db, paths.sub(hid, 'accounts')));
  batch.set(account, {
    name: goal.name.trim().slice(0, 40),
    type: 'savings',
    openingBalanceCents: 0,
    openedOn: entry.date,
  });
  batch.update(doc(db, paths.sub(hid, 'goals'), goal.id), { accountId: account.id });
  addEntryToBatch(batch, hid, { ...entry, accountId: account.id });
  return batch.commit();
}

/** Create one entry. Not awaited by screens: it applies locally at once and syncs when online. */
export function createEntry(hid: string, entry: NewEntry): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  const batch = writeBatch(db);
  addEntryToBatch(batch, hid, entry);
  return batch.commit();
}

/**
 * Change an entry. The month totals move with it in the same batch: the old values come off
 * its old month and the new values go on its new month (both months when the date moved).
 * Who logged it never changes. Not awaited by screens.
 */
export function updateEntry(
  hid: string,
  before: Entry,
  after: Omit<NewEntry, 'memberId'>,
): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  const batch = writeBatch(db);
  const month = monthOfDateKey(after.date);
  batch.update(doc(db, paths.sub(hid, 'entries'), before.id), {
    type: after.type,
    amountCents: after.amountCents,
    date: after.date,
    month,
    // A field cleared in the edit is removed, not left behind.
    categoryId: after.categoryId ?? deleteField(),
    accountId: after.accountId ?? deleteField(),
    note: after.note ? after.note.slice(0, 500) : deleteField(),
    updatedAt: serverTimestamp(),
  });
  const deltas = monthDeltasForChange(before, { ...after, month });
  for (const [key, delta] of Object.entries(deltas)) {
    const increments = monthIncrements(delta);
    if (Object.keys(increments).length > 0) {
      batch.set(refs.monthRaw(hid, key), increments, { merge: true });
    }
  }
  return batch.commit();
}

/** Delete an entry and take it off its month's totals, in one batch. Not awaited by screens. */
export function deleteEntry(
  hid: string,
  entry: Entry,
  /** A bill this entry was the last payment of: its next due date goes back to `nextDate`. */
  bill?: { id: string; nextDate: DateKey },
): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  const batch = writeBatch(db);
  batch.delete(doc(db, paths.sub(hid, 'entries'), entry.id));
  for (const [key, delta] of Object.entries(monthDeltasForChange(entry, null))) {
    batch.set(refs.monthRaw(hid, key), monthIncrements(delta), { merge: true });
  }
  if (bill) {
    batch.update(refs.recurringItem(hid, bill.id).withConverter(null), {
      nextDate: bill.nextDate,
    });
  }
  return batch.commit();
}

/**
 * Set one category's plan for a month. The month may not have its own plan yet (plans carry
 * forward from the last month that has one), so the whole plan is written: `basePlan` plus
 * the change. Not awaited by screens.
 */
export function setPlannedAmount(
  hid: string,
  month: MonthKey,
  basePlan: Record<string, Cents>,
  categoryId: string,
  cents: Cents,
): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  const batch = writeBatch(db);
  batch.set(doc(db, paths.sub(hid, 'budgets'), month), {
    plannedCents: { ...basePlan, [categoryId]: cents },
  });
  return batch.commit();
}
