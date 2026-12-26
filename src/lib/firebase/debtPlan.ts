import { paywallInstead } from '@/lib/paywall';
import { deleteDoc, setDoc } from '@react-native-firebase/firestore';

import type { DebtPlan } from '@/types';

import { refs } from './paths';

/** Save the chosen payoff plan (replaces the old one). Not awaited by screens (works offline). */
export function saveDebtPlan(hid: string, plan: DebtPlan): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  return setDoc(refs.debtPlan(hid), plan);
}

/** Delete the payoff plan (debts and payments stay). Not awaited by screens. */
export function deleteDebtPlan(hid: string): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  return deleteDoc(refs.debtPlan(hid));
}
