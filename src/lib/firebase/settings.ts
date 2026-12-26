import { paywallInstead } from '@/lib/paywall';
import { doc, getDocs, setDoc, writeBatch } from '@react-native-firebase/firestore';

import type { Cents, Entry, MonthKey, ReminderSettings } from '@/types';

import { db } from './app';
import { paths, refs } from './paths';

/** Save this person's reminder choices. Not awaited by screens (works offline). */
export function saveReminderSettings(uid: string, settings: ReminderSettings): Promise<void> {
  return setDoc(doc(db, paths.userPrivate(uid, 'reminders')), { ...settings });
}

export interface CategoryChange {
  id: string;
  name: string;
  order: number;
  quick: boolean;
  archived: boolean;
}

/**
 * Save "Categories and budgets": every category's name, order, quick button and archived flag,
 * and this month's plan, in one batch. Not awaited by screens.
 */
export function saveCategories(
  hid: string,
  changes: CategoryChange[],
  month: MonthKey,
  plannedCents: Record<string, Cents>,
): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  const batch = writeBatch(db);
  for (const change of changes) {
    batch.update(doc(db, paths.sub(hid, 'categories'), change.id), {
      name: change.name,
      order: change.order,
      quick: change.quick,
      archived: change.archived,
    });
  }
  batch.set(refs.budget(hid, month), { id: month, plannedCents });
  return batch.commit();
}

/** Every entry of the household, for "Export data". Uses the phone's copy when offline. */
export async function fetchAllEntries(hid: string): Promise<Entry[]> {
  const snapshot = await getDocs(refs.entries(hid));
  return snapshot.docs.map((d) => d.data());
}
