import { paywallInstead } from '@/lib/paywall';
import {
  collection,
  deleteDoc,
  doc,
  setDoc,
  updateDoc,
  writeBatch,
} from '@react-native-firebase/firestore';

import { nextPayday } from '@/lib/money';
import type { Cents, DateKey, EntryTemplate, Frequency, RecurringItem } from '@/types';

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
  /** A note typed in Quick add; else the paycheck's name. */
  note?: string;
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
  /**
   * False for a payday before the paycheck's next one (logged from Quick add for a day before
   * the person started): it is linked to the paycheck, and the next payday stays as it is.
   */
  advance = true,
): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  const batch = writeBatch(db);
  addEntryToBatch(batch, hid, {
    type: 'income',
    amountCents: actual.amountCents,
    date: actual.date,
    categoryId: item.template.categoryId,
    memberId: actual.memberId,
    note: actual.note || item.name,
    recurringId: item.id,
  });
  if (advance) {
    batch.update(refs.recurringItem(hid, item.id).withConverter(null), {
      nextDate: advanced(item),
    });
  }
  return batch.commit();
}

/** "No paycheck this time": move to the next payday without recording anything. */
export function skipPayday(hid: string, item: RecurringItem): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  return updateDoc(refs.recurringItem(hid, item.id).withConverter(null), {
    nextDate: advanced(item),
  });
}

/**
 * "Paid" on a bill or debt payment: record it as an entry (the amount really paid, asked in a
 * popup that starts on the usual one; Josue's rule) on `date`, and move the item to its next
 * due date, in one batch. The bill's usual amount stays as it is. Not awaited by screens.
 */
export function markBillPaid(
  hid: string,
  item: RecurringItem,
  paid: { date: DateKey; memberId: string; amountCents?: Cents },
  /**
   * False when it pays the due date before the next one (December's rent, paid late, while
   * January's is next): the entry is linked to the bill and the next due date stays.
   */
  advance = true,
): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  const batch = writeBatch(db);
  addEntryToBatch(batch, hid, {
    type: item.template.type,
    amountCents: paid.amountCents ?? item.template.amountCents,
    date: paid.date,
    categoryId: item.template.categoryId,
    accountId: item.template.accountId,
    memberId: paid.memberId,
    note: item.name,
    recurringId: item.id,
  });
  if (advance) {
    batch.update(refs.recurringItem(hid, item.id).withConverter(null), {
      nextDate: advanced(item),
    });
  }
  return batch.commit();
}

export interface PaymentOptions {
  /** A repeating payment this one takes the place of: it moves on to its next due date. */
  covers?: RecurringItem;
  /** It pays the due date before `covers`' next one: linked to it, the next date stays. */
  coversEarlier?: boolean;
  /**
   * "Repeat every month": a debt payment sets up the debt's monthly payment; an expense becomes
   * a monthly bill in its category (Bills, reminders, "Bills coming up").
   */
  repeat?: { name: string; dueDay: number; nextDate: DateKey; remind: boolean };
}

/**
 * Log a payment from Quick add (a debt payment, or an expense that pays a bill), with its month
 * totals and the repeating item changes it brings, all in one batch. Not awaited by screens.
 */
export function createPayment(
  hid: string,
  entry: NewEntry,
  options: PaymentOptions,
): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  const batch = writeBatch(db);
  addEntryToBatch(batch, hid, { ...entry, recurringId: options.covers?.id });
  if (options.covers && !options.coversEarlier) {
    batch.update(refs.recurringItem(hid, options.covers.id).withConverter(null), {
      nextDate: advanced(options.covers),
    });
  }
  if (options.repeat) {
    const template: Record<string, unknown> =
      entry.type === 'expense'
        ? {
            type: 'expense',
            amountCents: entry.amountCents,
            categoryId: entry.categoryId,
            memberId: entry.memberId,
          }
        : {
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

/** A bill, income or repeating debt payment as the Bills form saves it. */
export interface RecurringInput {
  name: string;
  template: EntryTemplate;
  frequency: Frequency;
  dueDay?: number;
  nextDate: DateKey;
  remind: boolean;
  estimate?: boolean;
}

function recurringData(input: RecurringInput): Record<string, unknown> {
  const template: Record<string, unknown> = {
    type: input.template.type,
    amountCents: input.template.amountCents,
    memberId: input.template.memberId,
  };
  if (input.template.categoryId) template.categoryId = input.template.categoryId;
  if (input.template.accountId) template.accountId = input.template.accountId;
  const data: Record<string, unknown> = {
    name: input.name.trim().slice(0, 60),
    template,
    frequency: input.frequency,
    nextDate: input.nextDate,
    remind: input.remind,
  };
  if (input.dueDay) data.dueDay = input.dueDay;
  if (input.estimate !== undefined) data.estimate = input.estimate;
  return data;
}

/**
 * Bill reminders turned on in Reminders: bills and repeating payments saved while they were
 * off were saved without a reminder of their own, so they never reminded anyone. Turn theirs on.
 */
export function remindAllBills(hid: string, items: RecurringItem[]): Promise<void> {
  const off = items.filter((item) => !item.remind && item.template?.type !== 'income');
  // No paywall check: this only fixes a flag, it adds nothing.
  if (off.length === 0) return Promise.resolve();
  const batch = writeBatch(db);
  for (const item of off)
    batch.update(doc(db, paths.sub(hid, 'recurring'), item.id), { remind: true });
  return batch.commit();
}

/** Add a bill or repeating item (mockup 25). Not awaited by screens. */
export function createRecurring(hid: string, input: RecurringInput): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  return setDoc(doc(collection(db, paths.sub(hid, 'recurring'))), recurringData(input));
}

/**
 * "Not now" on Home's "Looks like a monthly bill?" card: remember the day, so the same spending
 * isn't suggested again for a while (BILL_HINT_SNOOZE_DAYS). Per person.
 */
export function snoozeBillHint(uid: string, key: string, today: DateKey): Promise<void> {
  return setDoc(
    doc(db, paths.userPrivate(uid, 'billHints')),
    { snoozed: { [key]: today } },
    { merge: true },
  );
}

/** Change a bill or repeating item. Replaces it, so cleared fields go away. */
export function updateRecurring(hid: string, id: string, input: RecurringInput): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  return setDoc(refs.recurringItem(hid, id).withConverter(null), recurringData(input));
}

/** Stop a bill or repeating item. Entries already logged for it stay. */
export function deleteRecurring(hid: string, id: string): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  return deleteDoc(refs.recurringItem(hid, id).withConverter(null));
}
