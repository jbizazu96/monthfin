import { collection, doc } from '@react-native-firebase/firestore';

import type { MonthKey } from '@/types';

import { db } from './app';
import {
  accountConverter,
  budgetConverter,
  categoryConverter,
  debtPlanConverter,
  entryConverter,
  goalConverter,
  householdConverter,
  monthConverter,
  recurringConverter,
  remindersConverter,
  streakConverter,
  winsConverter,
  userConverter,
} from './converters';

// Every Firestore path in the app comes from here, already typed with its converter.
// Layout (see CLAUDE.md "Data model"):
//   users/{uid}, users/{uid}/private/{streak|reminders|checkin|alerts|wins}, users/{uid}/pushTokens
//   households/{hid} and its subcollections

export const paths = {
  user: (uid: string) => `users/${uid}`,
  userPrivate: (uid: string, docId: 'streak' | 'reminders' | 'checkin' | 'alerts' | 'wins') =>
    `users/${uid}/private/${docId}`,
  /** One document per phone that gets push notifications; the id is the FCM token. */
  pushTokens: (uid: string) => `users/${uid}/pushTokens`,
  household: (hid: string) => `households/${hid}`,
  households: () => 'households',
  sub: (hid: string, name: HouseholdCollection) => `households/${hid}/${name}`,
};

export type HouseholdCollection =
  | 'categories'
  | 'budgets'
  | 'accounts'
  | 'entries'
  | 'recurring'
  | 'goals'
  | 'months'
  | 'checkins'
  | 'debtPlan'
  | 'invites';

export const refs = {
  user: (uid: string) => doc(db, paths.user(uid)).withConverter(userConverter),
  streak: (uid: string) => doc(db, paths.userPrivate(uid, 'streak')).withConverter(streakConverter),
  wins: (uid: string) => doc(db, paths.userPrivate(uid, 'wins')).withConverter(winsConverter),
  reminders: (uid: string) =>
    doc(db, paths.userPrivate(uid, 'reminders')).withConverter(remindersConverter),
  household: (hid: string) => doc(db, paths.household(hid)).withConverter(householdConverter),
  /** A new household document with a generated id (not written yet). */
  newHousehold: () => doc(collection(db, paths.households())).withConverter(householdConverter),

  categories: (hid: string) =>
    collection(db, paths.sub(hid, 'categories')).withConverter(categoryConverter),
  budgets: (hid: string) =>
    collection(db, paths.sub(hid, 'budgets')).withConverter(budgetConverter),
  budget: (hid: string, month: MonthKey) =>
    doc(db, paths.sub(hid, 'budgets'), month).withConverter(budgetConverter),
  accounts: (hid: string) =>
    collection(db, paths.sub(hid, 'accounts')).withConverter(accountConverter),
  recurring: (hid: string) =>
    collection(db, paths.sub(hid, 'recurring')).withConverter(recurringConverter),
  recurringItem: (hid: string, id: string) =>
    doc(db, paths.sub(hid, 'recurring'), id).withConverter(recurringConverter),
  entries: (hid: string) => collection(db, paths.sub(hid, 'entries')).withConverter(entryConverter),
  entry: (hid: string, id: string) =>
    doc(db, paths.sub(hid, 'entries'), id).withConverter(entryConverter),
  /** A new entry document with a generated id (not written yet). Raw data: see entries.ts. */
  newEntry: (hid: string) => doc(collection(db, paths.sub(hid, 'entries'))),
  goals: (hid: string) => collection(db, paths.sub(hid, 'goals')).withConverter(goalConverter),
  months: (hid: string) => collection(db, paths.sub(hid, 'months')).withConverter(monthConverter),
  month: (hid: string, month: MonthKey) =>
    doc(db, paths.sub(hid, 'months'), month).withConverter(monthConverter),
  /** The household's debt payoff plan (one doc, id 'current'). */
  debtPlan: (hid: string) =>
    doc(db, paths.sub(hid, 'debtPlan'), 'current').withConverter(debtPlanConverter),
  /** Monthly check-ins, one doc per month looked back at (id 'YYYY-MM'). Only ids are read. */
  checkins: (hid: string) => collection(db, paths.sub(hid, 'checkins')),
  checkin: (hid: string, month: MonthKey) => doc(db, paths.sub(hid, 'checkins'), month),
  /** Raw month doc, for increment() writes the typed converter can't express. */
  monthRaw: (hid: string, month: MonthKey) => doc(db, paths.sub(hid, 'months'), month),
};
