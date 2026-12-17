import { collection, doc, updateDoc, writeBatch } from '@react-native-firebase/firestore';

import type { Cents, DateKey, GoalType, MonthKey } from '@/types';

import { db } from './app';
import { paths } from './paths';

export interface NewGoal {
  name: string;
  type: GoalType;
  targetCents: Cents;
  targetDate: MonthKey;
  /** Pay-off goals: the debt. Savings goals get a new savings account instead. */
  accountId?: string;
  /** Savings goals: the planned monthly amount. */
  monthlyCents?: Cents;
}

/**
 * Add a goal after onboarding. A savings goal gets its own savings account (starting at $0) in
 * the same batch, so money put toward it counts. Not awaited by screens.
 */
export function createGoal(hid: string, goal: NewGoal, today: DateKey): Promise<void> {
  const batch = writeBatch(db);
  const name = goal.name.trim().slice(0, 60);
  let accountId = goal.accountId;
  if (goal.type === 'save') {
    const account = doc(collection(db, paths.sub(hid, 'accounts')));
    batch.set(account, {
      name: name.slice(0, 40),
      type: 'savings',
      openingBalanceCents: 0,
      openedOn: today,
    });
    accountId = account.id;
  }
  const data: Record<string, unknown> = {
    name,
    type: goal.type,
    targetCents: goal.targetCents,
    targetDate: goal.targetDate,
  };
  if (accountId) data.accountId = accountId;
  if (goal.type === 'save' && goal.monthlyCents !== undefined)
    data.monthlyCents = goal.monthlyCents;
  batch.set(doc(collection(db, paths.sub(hid, 'goals'))), data);
  return batch.commit();
}

/** Set a goal's planned monthly amount. Not awaited by screens. */
export function setGoalMonthly(hid: string, goalId: string, monthlyCents: Cents): Promise<void> {
  return updateDoc(doc(db, paths.sub(hid, 'goals'), goalId), { monthlyCents });
}
