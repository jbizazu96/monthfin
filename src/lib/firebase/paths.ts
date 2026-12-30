import { collection, doc } from '@react-native-firebase/firestore';

import type { MonthKey } from '@/types';

import { db } from './app';
import {
  accountConverter,
  budgetConverter,
  categoryConverter,
  coachMessageConverter,
  coachStateConverter,
  coachThreadConverter,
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
//   users/{uid}, users/{uid}/private/{streak|reminders|checkin|alerts|wins|review}, users/{uid}/pushTokens
//   households/{hid} and its subcollections
//   coach/{uid}, coach/{uid}/threads/{id}, coach/{uid}/threads/{id}/messages/{id}
//   subscriptions/{uid}
//   config/app, feedback/{id}

export const paths = {
  user: (uid: string) => `users/${uid}`,
  /** Settings set on the admin dashboard (minimum version, Home's notice); everyone reads them. */
  appConfig: () => 'config/app',
  /** Send feedback messages (create only). */
  feedback: () => 'feedback',
  userPrivate: (
    uid: string,
    docId:
      | 'streak'
      | 'reminders'
      | 'checkin'
      | 'alerts'
      | 'wins'
      | 'review'
      | 'billHints'
      | 'tour'
      | 'invite'
      | 'homeAsks',
  ) => `users/${uid}/private/${docId}`,
  /** One document per phone that gets push notifications; the id is the FCM token. */
  pushTokens: (uid: string) => `users/${uid}/pushTokens`,
  household: (hid: string) => `households/${hid}`,
  households: () => 'households',
  sub: (hid: string, name: HouseholdCollection) => `households/${hid}/${name}`,
  /** Coach: counters, chats and messages, private to the person (written by askCoach). */
  coach: (uid: string) => `coach/${uid}`,
  coachThreads: (uid: string) => `coach/${uid}/threads`,
  coachMessages: (uid: string, threadId: string) => `coach/${uid}/threads/${threadId}/messages`,
  /** MonthFin Pro: the person's own subscription (written only by the server). */
  subscription: (uid: string) => `subscriptions/${uid}`,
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
  /** When MonthFin last asked for a store rating: { askedOn: 'YYYY-MM-DD' }. */
  review: (uid: string) => doc(db, paths.userPrivate(uid, 'review')),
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

  coach: (uid: string) => doc(db, paths.coach(uid)).withConverter(coachStateConverter),
  coachThreads: (uid: string) =>
    collection(db, paths.coachThreads(uid)).withConverter(coachThreadConverter),
  coachThread: (uid: string, threadId: string) => doc(db, paths.coachThreads(uid), threadId),
  coachMessages: (uid: string, threadId: string) =>
    collection(db, paths.coachMessages(uid, threadId)).withConverter(coachMessageConverter),
};
