import { collection, doc, writeBatch, type WriteBatch } from '@react-native-firebase/firestore';

import type { AccountType, Cents, DateKey } from '@/types';

import { db } from './app';
import { paths } from './paths';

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
  const batch = writeBatch(db);
  addDebtToBatch(batch, hid, debt, options);
  return batch.commit();
}
