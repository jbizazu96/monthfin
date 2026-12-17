import { collection, doc, updateDoc, writeBatch } from '@react-native-firebase/firestore';

import { nextPayday } from '@/lib/money';
import type { Cents, DateKey, RecurringItem } from '@/types';

import { db } from './app';
import { addEntryToBatch, type NewEntry } from './entries';
import { paths, refs } from './paths';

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
export function recordPayday(
  hid: string,
  item: RecurringItem,
  actual: PaydayActual,
): Promise<void> {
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

/**
 * "Paid" on a bill or debt payment: record it as an entry (its usual amount, on `date`) and
 * move the item to its next due date, in one batch. Not awaited by screens.
 */
export function markBillPaid(
  hid: string,
  item: RecurringItem,
  paid: { date: DateKey; memberId: string },
): Promise<void> {
  const batch = writeBatch(db);
  addEntryToBatch(batch, hid, {
    type: item.template.type,
    amountCents: item.template.amountCents,
    date: paid.date,
    categoryId: item.template.categoryId,
    accountId: item.template.accountId,
    memberId: paid.memberId,
    note: item.name,
  });
  batch.update(refs.recurringItem(hid, item.id).withConverter(null), { nextDate: advanced(item) });
  return batch.commit();
}

export interface DebtPaymentOptions {
  /** A repeating payment this one takes the place of: it moves on to its next due date. */
  covers?: RecurringItem;
  /** "Repeat every month": set up a monthly repeating payment for this debt. */
  repeat?: { name: string; dueDay: number; nextDate: DateKey; remind: boolean };
}

/**
 * Log a debt payment (Quick add or Debt detail), with its month totals, plus the repeating
 * payment changes it brings, all in one batch. Not awaited by screens.
 */
export function createDebtPayment(
  hid: string,
  entry: NewEntry,
  options: DebtPaymentOptions,
): Promise<void> {
  const batch = writeBatch(db);
  addEntryToBatch(batch, hid, entry);
  if (options.covers) {
    batch.update(refs.recurringItem(hid, options.covers.id).withConverter(null), {
      nextDate: advanced(options.covers),
    });
  }
  if (options.repeat) {
    const template: Record<string, unknown> = {
      type: 'debt_payment',
      amountCents: entry.amountCents,
      accountId: entry.accountId,
      memberId: entry.memberId,
    };
    batch.set(doc(collection(db, paths.sub(hid, 'recurring'))), {
      name: options.repeat.name.trim().slice(0, 60),
      template,
      frequency: 'monthly',
      dueDay: options.repeat.dueDay,
      nextDate: options.repeat.nextDate,
      remind: options.repeat.remind,
    });
  }
  return batch.commit();
}
