import { onSnapshot, query, where } from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';

import type {
  Account,
  Category,
  DateKey,
  Entry,
  EntryType,
  MonthKey,
  MonthSummary,
  RecurringItem,
  ReminderSettings,
} from '@/types';

import { refs } from './paths';

// Small typed hooks that keep a Firestore listener open while a screen is mounted.
// `undefined` means still loading. Listeners also see this phone's own writes right away,
// before they reach the server, so the app works offline.

interface Keyed<T> {
  key: string;
  value: T;
}

type Listen<T> = (onValue: (value: T) => void, onError: () => void) => () => void;

/**
 * Keep one listener open for `key`. `key` must change whenever what `listen` reads changes
 * (it is built from the same ids and dates), so the listener restarts then.
 * A result for an older key is never returned. On an error, `whenError` is used.
 */
function useListener<T>(key: string, listen: Listen<T>, whenError: T): T | undefined {
  const [state, setState] = useState<Keyed<T> | null>(null);
  useEffect(
    () =>
      listen(
        (value) => setState({ key, value }),
        () => setState({ key, value: whenError }),
      ),
    // `listen` and `whenError` are new on every render; `key` stands for what they read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  return state?.key === key ? state.value : undefined;
}

/** All recurring items of the household (paychecks, bills, debt payments). */
export function useRecurring(hid: string): RecurringItem[] | undefined {
  return useListener<RecurringItem[]>(
    `recurring|${hid}`,
    (onValue, onError) =>
      onSnapshot(refs.recurring(hid), (s) => onValue(s.docs.map((d) => d.data())), onError),
    [],
  );
}

/** This person's reminder choices; null when they never saved any. */
export function useReminderSettings(uid: string): ReminderSettings | null | undefined {
  return useListener<ReminderSettings | null>(
    `reminders|${uid}`,
    (onValue, onError) =>
      onSnapshot(
        refs.reminders(uid),
        (s) => onValue(s.exists() ? (s.data() ?? null) : null),
        onError,
      ),
    null,
  );
}

/** The month summary (totals kept in step with entries); null before the first entry. */
export function useMonth(hid: string, month: MonthKey): MonthSummary | null | undefined {
  return useListener<MonthSummary | null>(
    `month|${hid}|${month}`,
    (onValue, onError) =>
      onSnapshot(
        refs.month(hid, month),
        (s) => onValue(s.exists() ? (s.data() ?? null) : null),
        onError,
      ),
    null,
  );
}

/** Categories that are not archived, in their saved order. */
export function useCategories(hid: string): Category[] | undefined {
  return useListener<Category[]>(
    `categories|${hid}`,
    (onValue, onError) =>
      onSnapshot(
        refs.categories(hid),
        (s) =>
          onValue(
            s.docs
              .map((d) => d.data())
              .filter((category) => !category.archived)
              .sort((a, b) => a.order - b.order),
          ),
        onError,
      ),
    [],
  );
}

/** Debts, credit cards and savings accounts. */
export function useAccounts(hid: string): Account[] | undefined {
  return useListener<Account[]>(
    `accounts|${hid}`,
    (onValue, onError) =>
      onSnapshot(
        refs.accounts(hid),
        (s) => onValue(s.docs.map((d) => d.data()).sort((a, b) => a.name.localeCompare(b.name))),
        onError,
      ),
    [],
  );
}

/**
 * Entries on one day, newest first. Sorted here rather than in the query, so Firestore needs
 * no extra index. An entry saved on this phone but not yet on the server has no createdAt yet;
 * it is the newest, so it goes first.
 */
export function useEntriesOn(hid: string, date: DateKey): Entry[] | undefined {
  return useListener<Entry[]>(
    `entriesOn|${hid}|${date}`,
    (onValue, onError) =>
      onSnapshot(
        query(refs.entries(hid), where('date', '==', date)),
        (s) => onValue(s.docs.map((d) => d.data()).sort(newestFirst)),
        onError,
      ),
    [],
  );
}

/** The entry types that change a debt or savings balance. */
const BALANCE_TYPES: EntryType[] = [
  'debt_payment',
  'new_debt',
  'savings_deposit',
  'savings_withdrawal',
  'adjustment',
];

/**
 * Every entry that changes an account balance (CLAUDE.md: balances are opening balance plus
 * that account's entries; fine at a family's scale).
 */
export function useBalanceEntries(hid: string): Entry[] | undefined {
  return useListener<Entry[]>(
    `balanceEntries|${hid}`,
    (onValue, onError) =>
      onSnapshot(
        query(refs.entries(hid), where('type', 'in', BALANCE_TYPES)),
        (s) => onValue(s.docs.map((d) => d.data())),
        onError,
      ),
    [],
  );
}

function newestFirst(a: Entry, b: Entry): number {
  const time = (entry: Entry) => entry.createdAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
  return time(b) - time(a);
}
