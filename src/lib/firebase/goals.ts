import { paywallInstead } from '@/lib/paywall';
import {
  collection,
  doc,
  getDocs,
  updateDoc,
  writeBatch,
  type WriteBatch,
} from '@react-native-firebase/firestore';

import type {
  Account,
  Cents,
  DateKey,
  Goal,
  GoalType,
  MonthKey,
  PurchasePlan,
  RecurringItem,
} from '@/types';

import { db } from './app';
import { paths, refs } from './paths';

export interface NewGoal {
  name: string;
  type: GoalType;
  targetCents: Cents;
  targetDate: MonthKey;
  /** Savings goals: the month saving starts. */
  startMonth?: MonthKey;
  /** Pay-off goals: the debt. Savings goals get a new savings account instead. */
  accountId?: string;
  /** Savings goals: the planned monthly amount. */
  monthlyCents?: Cents;
  /** Big purchase planner: the plan behind a savings goal. */
  purchase?: PurchasePlan;
  /** Savings goals: what is already saved for it, the savings account's starting balance. */
  startCents?: Cents;
}

/**
 * Add a goal after onboarding. A savings goal gets its own savings account (starting at what is
 * already saved for it) in
 * the same batch, so money put toward it counts. Not awaited by screens.
 */
export function createGoal(hid: string, goal: NewGoal, today: DateKey): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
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
      openingBalanceCents: goal.startCents ?? 0,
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
  if (goal.type === 'save' && goal.startMonth) data.startMonth = goal.startMonth;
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
  if (paywallInstead()) return Promise.resolve();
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
 * Delete a goal everywhere, in one batch: the goal and, for a savings goal, its savings account
 * and repeating deposits (`goalRemoval` in features/goals/logic.ts decides which). Past
 * deposit entries stay in their months. A pay-off goal's debt stays. Not awaited.
 */
export function deleteGoal(
  hid: string,
  goalId: string,
  removal: { accountId: string | null; recurringIds: string[] },
): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  const batch = writeBatch(db);
  batch.delete(doc(db, paths.sub(hid, 'goals'), goalId));
  deleteSavingsToBatch(
    batch,
    hid,
    removal.accountId ? [removal.accountId] : [],
    removal.recurringIds,
  );
  return batch.commit();
}

/** Delete savings accounts and repeating items in one batch (left-over accounts cleanup). */
export function deleteSavingsAccounts(
  hid: string,
  accountIds: string[],
  recurringIds: string[],
): Promise<void> {
  const batch = writeBatch(db);
  deleteSavingsToBatch(batch, hid, accountIds, recurringIds);
  return batch.commit();
}

function deleteSavingsToBatch(
  batch: WriteBatch,
  hid: string,
  accountIds: string[],
  recurringIds: string[],
) {
  for (const id of accountIds) batch.delete(doc(db, paths.sub(hid, 'accounts'), id));
  for (const id of recurringIds) batch.delete(doc(db, paths.sub(hid, 'recurring'), id));
}

/**
 * Accounts, then goals, then repeating items, read in that order: a goal and its savings
 * account are always written in one batch, so every account read here already has its goal
 * in the goals read after it (no new account looks like a left-over one).
 */
export async function readSavingsData(
  hid: string,
): Promise<{ accounts: Account[]; goals: Goal[]; recurring: RecurringItem[] }> {
  const accounts = (await getDocs(refs.accounts(hid))).docs.map((d) => d.data());
  const goals = (await getDocs(refs.goals(hid))).docs.map((d) => d.data());
  const recurring = (await getDocs(refs.recurring(hid))).docs.map((d) => d.data());
  return { accounts, goals, recurring };
}

/**
 * Change what a savings goal started with (its savings account's starting balance), from the
 * goal's page. Deposits logged since stay. Not awaited by screens.
 */
export function setSavingsStart(hid: string, accountId: string, cents: Cents): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  return updateDoc(doc(db, paths.sub(hid, 'accounts'), accountId), { openingBalanceCents: cents });
}

/** Move a goal's "by when" month (keeping its monthly amount). Not awaited by screens. */
export function setGoalDate(hid: string, goalId: string, targetDate: MonthKey): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  return updateDoc(doc(db, paths.sub(hid, 'goals'), goalId), { targetDate });
}

/** Set the month a savings goal starts saving. Not awaited by screens. */
export function setGoalStart(hid: string, goalId: string, startMonth: MonthKey): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  return updateDoc(doc(db, paths.sub(hid, 'goals'), goalId), { startMonth });
}

/** Set how much a savings goal is for. Not awaited by screens. */
export function setGoalTarget(hid: string, goalId: string, targetCents: Cents): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  return updateDoc(doc(db, paths.sub(hid, 'goals'), goalId), { targetCents });
}

/** Set a goal's planned monthly amount. Not awaited by screens. */
export function setGoalMonthly(hid: string, goalId: string, monthlyCents: Cents): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  return updateDoc(doc(db, paths.sub(hid, 'goals'), goalId), { monthlyCents });
}
