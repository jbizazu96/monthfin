import { updateDoc, writeBatch } from '@react-native-firebase/firestore';

import { nextPayday } from '@/lib/money';
import type { Cents, DateKey, RecurringItem } from '@/types';

import { db } from './app';
import { addEntryToBatch } from './entries';
import { refs } from './paths';

/** The next due date after the one it is on now (from the expected day, not the actual one). */
function advanced(item: RecurringItem): DateKey {
  return nextPayday(item.nextDate, item.frequency, item.dueDay);
}

export interface PaydayActual {
  amountCents: Cents;
  /** When it really came in; decides which month it counts in. */
  date: DateKey;
  /** Who is logging it (entries always record the person who logged them). */
  memberId: string;
}

/**
 * Payday answered: record the real paycheck as income in the month of its real date, and move
 * the recurring item to its next predicted payday, all in one batch.
 * Not awaited by screens: works offline and syncs later.
 */
export function recordPayday(hid: string, item: RecurringItem, actual: PaydayActual): Promise<void> {
  const batch = writeBatch(db);
  addEntryToBatch(batch, hid, {
    type: 'income',
    amountCents: actual.amountCents,
    date: actual.date,
    categoryId: item.template.categoryId,
    memberId: actual.memberId,
    note: item.name,
  });
  batch.update(refs.recurringItem(hid, item.id).withConverter(null), { nextDate: advanced(item) });
  return batch.commit();
}

/** "No paycheck this time": move to the next payday without recording anything. */
export function skipPayday(hid: string, item: RecurringItem): Promise<void> {
  return updateDoc(refs.recurringItem(hid, item.id).withConverter(null), {
    nextDate: advanced(item),
  });
}
