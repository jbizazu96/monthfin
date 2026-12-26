import { paywallInstead } from '@/lib/paywall';
import {
  collection,
  deleteField,
  doc,
  setDoc,
  updateDoc,
  writeBatch,
  type WriteBatch,
} from '@react-native-firebase/firestore';

import type { Account, AccountType, Cents, DateKey, Goal, RecurringItem } from '@/types';

import { db } from './app';
import { paths, refs } from './paths';

export interface NewDebt {
  name: string;
  type: Exclude<AccountType, 'savings'>;
  balanceCents: Cents;
  minPaymentCents: Cents;
  interestRate?: number;
  dueDay: number;
  /** The first payment's due date. */
  nextDate: DateKey;
}

/**
 * Add "create this debt" to a batch: the debt account and, when there is a monthly payment, a
 * repeating monthly payment for it (a bill with a reminder). Returns the account id.
 * Used by onboarding and by Bills → Add → Debt payment, so both save debts the same way.
 */
export function addDebtToBatch(
  batch: WriteBatch,
  hid: string,
  debt: NewDebt,
  options: { uid: string; today: DateKey; remind: boolean },
): string {
  const account = doc(collection(db, paths.sub(hid, 'accounts')));
  const name = debt.name.trim().slice(0, 40);
  batch.set(account, {
    name,
    type: debt.type,
    openingBalanceCents: debt.balanceCents,
    openedOn: options.today,
    ...(debt.interestRate !== undefined ? { interestRate: debt.interestRate } : {}),
    minPaymentCents: debt.minPaymentCents,
  });
  if (debt.minPaymentCents > 0) {
    batch.set(doc(collection(db, paths.sub(hid, 'recurring'))), {
      name,
      template: {
        type: 'debt_payment',
        amountCents: debt.minPaymentCents,
        accountId: account.id,
        memberId: options.uid,
      },
      frequency: 'monthly',
      dueDay: debt.dueDay,
      nextDate: debt.nextDate,
      remind: options.remind,
    });
  }
  return account.id;
}

/** Add one debt after onboarding. Not awaited by screens. */
export function createDebt(
  hid: string,
  debt: NewDebt,
  options: { uid: string; today: DateKey; remind: boolean },
): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  const batch = writeBatch(db);
  addDebtToBatch(batch, hid, debt, options);
  return batch.commit();
}

export interface DebtChanges {
  name: string;
  type: Exclude<AccountType, 'savings'>;
  /** The new starting balance (the screen works it out from "left to pay"). */
  openingBalanceCents: Cents;
  minPaymentCents: Cents;
  interestRate?: number;
  dueDay: number;
  nextDate: DateKey;
}

/**
 * Change a debt and keep its repeating monthly payment in step, in one batch: update the
 * payment (or add one, or stop it when the payment is $0). Not awaited by screens.
 */
export function updateDebt(
  hid: string,
  account: Account,
  changes: DebtChanges,
  repeat: RecurringItem | undefined,
  options: { uid: string; remind: boolean },
): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  const batch = writeBatch(db);
  const name = changes.name.trim().slice(0, 40);
  batch.update(doc(db, paths.sub(hid, 'accounts'), account.id), {
    name,
    type: changes.type,
    openingBalanceCents: changes.openingBalanceCents,
    minPaymentCents: changes.minPaymentCents,
    interestRate: changes.interestRate ?? deleteField(),
  });
  if (repeat && changes.minPaymentCents <= 0) {
    batch.delete(refs.recurringItem(hid, repeat.id).withConverter(null));
  } else if (repeat) {
    batch.update(refs.recurringItem(hid, repeat.id).withConverter(null), {
      name,
      'template.amountCents': changes.minPaymentCents,
      dueDay: changes.dueDay,
      nextDate: changes.nextDate,
    });
  } else if (changes.minPaymentCents > 0) {
    batch.set(doc(collection(db, paths.sub(hid, 'recurring'))), {
      name,
      template: {
        type: 'debt_payment',
        amountCents: changes.minPaymentCents,
        accountId: account.id,
        memberId: options.uid,
      },
      frequency: 'monthly',
      dueDay: changes.dueDay,
      nextDate: changes.nextDate,
      remind: options.remind,
    });
  }
  return batch.commit();
}

/**
 * Set what a debt gets each month (the debt page's pay-off goal card): change its repeating
 * payment, or add one due on `next` when it has none. The minimum payment stays as it is.
 * Not awaited by screens.
 */
export function setDebtPayment(
  hid: string,
  account: Account,
  cents: Cents,
  repeat: RecurringItem | undefined,
  options: { uid: string; remind: boolean; next: { dueDay: number; nextDate: DateKey } },
): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  if (repeat) {
    return updateDoc(refs.recurringItem(hid, repeat.id).withConverter(null), {
      'template.amountCents': cents,
    });
  }
  return setDoc(doc(collection(db, paths.sub(hid, 'recurring'))), {
    name: account.name.trim().slice(0, 40),
    template: {
      type: 'debt_payment',
      amountCents: cents,
      accountId: account.id,
      memberId: options.uid,
    },
    frequency: 'monthly',
    dueDay: options.next.dueDay,
    nextDate: options.next.nextDate,
    remind: options.remind,
  });
}

/**
 * Remove a debt with its repeating payments and pay-off goals, in one batch. Payments already
 * logged stay in the history and the month totals. Not awaited by screens.
 */
export function deleteDebt(
  hid: string,
  accountId: string,
  recurring: RecurringItem[],
  goals: Goal[],
): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  const batch = writeBatch(db);
  batch.delete(doc(db, paths.sub(hid, 'accounts'), accountId));
  for (const item of recurring) {
    if (item.template?.accountId === accountId) {
      batch.delete(refs.recurringItem(hid, item.id).withConverter(null));
    }
  }
  for (const goal of goals) {
    if (goal.accountId === accountId) batch.delete(doc(db, paths.sub(hid, 'goals'), goal.id));
  }
  return batch.commit();
}
