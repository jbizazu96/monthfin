import {
  collection,
  deleteDoc,
  doc,
  updateDoc,
  writeBatch,
  type WriteBatch,
} from '@react-native-firebase/firestore';

import type { Cents, DateKey, GoalType, MonthKey, PurchasePlan } from '@/types';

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
  /** Big purchase planner: the plan behind a savings goal. */
  purchase?: PurchasePlan;
}

/**
 * Add a goal after onboarding. A savings goal gets its own savings account (starting at $0) in
 * the same batch, so money put toward it counts. Not awaited by screens.
 */
export function createGoal(hid: string, goal: NewGoal, today: DateKey): Promise<void> {
  const batch = writeBatch(db);
  addGoalToBatch(batch, hid, goal, today);
  return batch.commit();
}

function addGoalToBatch(batch: WriteBatch, hid: string, goal: NewGoal, today: DateKey): void {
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
  if (goal.type === 'save' && goal.purchase) data.purchase = goal.purchase;
  batch.set(doc(collection(db, paths.sub(hid, 'goals'))), data);
}

/**
 * Big purchase planner, "Start the fund": the goal (with its savings account) and, when the
 * family chose trims, next month's lower plans for those categories, in one batch. The plan
 * carries forward month to month, like any plan. Not awaited by screens.
 */
export function startPurchaseFund(
  hid: string,
  goal: NewGoal,
  today: DateKey,
  trims: { month: MonthKey; plannedCents: Record<string, Cents> } | null,
): Promise<void> {
  const batch = writeBatch(db);
  addGoalToBatch(batch, hid, goal, today);
  if (trims) {
    // The whole plan for that month (the trimmed one), so other categories keep theirs.
    batch.set(doc(db, paths.sub(hid, 'budgets'), trims.month), {
      plannedCents: trims.plannedCents,
    });
  }
  return batch.commit();
}

/**
 * Delete a goal. Only the goal: a savings goal's account and the money put in stay (they are
 * real money, shown in Debts and savings), and a pay-off goal's debt stays. Not awaited.
 */
export function deleteGoal(hid: string, goalId: string): Promise<void> {
  return deleteDoc(doc(db, paths.sub(hid, 'goals'), goalId));
}

/** Set a goal's planned monthly amount. Not awaited by screens. */
export function setGoalMonthly(hid: string, goalId: string, monthlyCents: Cents): Promise<void> {
  return updateDoc(doc(db, paths.sub(hid, 'goals'), goalId), { monthlyCents });
}
