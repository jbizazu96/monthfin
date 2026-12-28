import { paywallInstead } from '@/lib/paywall';
import { doc, serverTimestamp, setDoc, writeBatch } from '@react-native-firebase/firestore';

import type { Cents, DateKey, MonthKey } from '@/types';

import { db } from './app';
import { paths, refs } from './paths';

export interface CheckinInput {
  /** The month looked back at; null when it was already checked in (only the plan changes). */
  month: MonthKey | null;
  /** The month being planned (the one after). */
  plannedMonth: MonthKey;
  plannedCents: Record<string, Cents>;
  memberId: string;
}

/**
 * Finish a monthly check-in: next month's plan and the check-in record in one batch, so a
 * check-in is never recorded without its plan. Not awaited by screens (works offline).
 */
export function saveCheckin(hid: string, input: CheckinInput): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  const batch = writeBatch(db);
  batch.set(refs.budget(hid, input.plannedMonth), {
    id: input.plannedMonth,
    plannedCents: input.plannedCents,
  });
  // A second visit to an already checked-in month only changes the plan.
  if (input.month) {
    batch.set(refs.checkin(hid, input.month), {
      memberId: input.memberId,
      createdAt: serverTimestamp(),
    });
  }
  return batch.commit();
}

/** "Later": hide the check-in card on Home for this person until `until`. Not awaited. */
export function snoozeCheckin(uid: string, until: DateKey): Promise<void> {
  return setDoc(
    doc(db, paths.userPrivate(uid, 'checkin')),
    { snoozedUntil: until },
    { merge: true },
  );
}

/** The check-in opened by itself for this month (first open of the next one): only once. */
export function markCheckinAutoOpened(uid: string, month: MonthKey): Promise<void> {
  return setDoc(doc(db, paths.userPrivate(uid, 'checkin')), { openedFor: month }, { merge: true });
}

/**
 * "Not now" on a month that has ended, then YES: keep using the plan for the next month. Saves
 * it as that month's own plan and marks the month `kept`, so the reminders and the Home card
 * stop for the whole household (it isn't a check-in: no win). Not awaited.
 */
export function keepPlanForNextMonth(
  hid: string,
  month: MonthKey,
  plannedMonth: MonthKey,
  plannedCents: Record<string, Cents>,
  memberId: string,
): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  const batch = writeBatch(db);
  batch.set(refs.budget(hid, plannedMonth), { id: plannedMonth, plannedCents });
  batch.set(refs.checkin(hid, month), { memberId, createdAt: serverTimestamp(), kept: true });
  return batch.commit();
}
