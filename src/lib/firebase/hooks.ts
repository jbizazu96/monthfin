import type { OwnSubscription } from '@/lib/plans';
import type { Streak } from '@/lib/streak';
import { doc, limit, onSnapshot, orderBy, query, where } from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';
import { isAutoInterest } from '@/lib/money/interest';

import type {
  Account,
  Budget,
  Category,
  CoachMessage,
  CoachState,
  CoachThread,
  DateKey,
  DebtPlan,
  Entry,
  EntryType,
  Goal,
  MonthKey,
  MonthSummary,
  RecurringItem,
  ReminderSettings,
} from '@/types';

import { db } from './app';
import { asOwnSubscription, type WinsRecord } from './converters';
import { paths, refs } from './paths';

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
 * A result for an older key is never returned. On an error, `whenError` is used (undefined
 * keeps it "still loading", for data where a wrong "none" would cause a write).
 */
function useListener<T>(key: string, listen: Listen<T>, whenError: T | undefined): T | undefined {
  const [state, setState] = useState<Keyed<T | undefined> | null>(null);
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

/** This person's logging streak; null before their first log. */
export function useStreak(uid: string): Streak | null | undefined {
  return useListener<Streak | null>(
    `streak|${uid}`,
    (onValue, onError) =>
      onSnapshot(refs.streak(uid), (s) => onValue(s.exists() ? (s.data() ?? null) : null), onError),
    null,
  );
}

/**
 * Badges this person has already seen; null before the first. Stays undefined when it can't be
 * read (signing out, account deleted): a null there would look like a first run and save again.
 */
export function useWinsRecord(uid: string): WinsRecord | null | undefined {
  return useListener<WinsRecord | null>(
    `wins|${uid}`,
    (onValue, onError) =>
      onSnapshot(refs.wins(uid), (s) => onValue(s.exists() ? (s.data() ?? null) : null), onError),
    undefined,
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

/** The household's debt payoff plan; null when none was picked yet. */
export function useDebtPlan(hid: string): DebtPlan | null | undefined {
  return useListener<DebtPlan | null>(
    `debtPlan|${hid}`,
    (onValue, onError) =>
      onSnapshot(
        refs.debtPlan(hid),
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

/** Every category, archived ones too, in their saved order (for "Categories and budgets"). */
export function useAllCategories(hid: string): Category[] | undefined {
  return useListener<Category[]>(
    `allCategories|${hid}`,
    (onValue, onError) =>
      onSnapshot(
        refs.categories(hid),
        (s) => onValue(s.docs.map((d) => d.data()).sort((a, b) => a.order - b.order)),
        onError,
      ),
    [],
  );
}

/** The household's goals, soonest target first. */
export function useGoals(hid: string): Goal[] | undefined {
  return useListener<Goal[]>(
    `goals|${hid}`,
    (onValue, onError) =>
      onSnapshot(
        refs.goals(hid),
        (s) =>
          onValue(
            s.docs
              .map((d) => d.data())
              .sort(
                (a, b) => a.targetDate.localeCompare(b.targetDate) || a.name.localeCompare(b.name),
              ),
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
        (s) =>
          onValue(
            s.docs
              .map((d) => d.data())
              .filter((e) => !isAutoInterest(e))
              .sort(newestFirst),
          ),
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

/** Every month summary of the household, by month key (a few dozen small docs at most). */
export function useMonths(hid: string): Record<MonthKey, MonthSummary> | undefined {
  return useListener<Record<MonthKey, MonthSummary>>(
    `months|${hid}`,
    (onValue, onError) =>
      onSnapshot(
        refs.months(hid),
        (s) => onValue(Object.fromEntries(s.docs.map((d) => [d.id, d.data()]))),
        onError,
      ),
    {},
  );
}

/** Every monthly plan of the household (one doc per month that has its own plan). */
export function useBudgets(hid: string): Budget[] | undefined {
  return useListener<Budget[]>(
    `budgets|${hid}`,
    (onValue, onError) =>
      onSnapshot(refs.budgets(hid), (s) => onValue(s.docs.map((d) => d.data())), onError),
    [],
  );
}

/** Until when this person hid the check-in card ("Later"); null when never. */
export function useCheckinSnooze(uid: string): DateKey | null | undefined {
  return useListener<DateKey | null>(
    `checkinSnooze|${uid}`,
    (onValue, onError) =>
      onSnapshot(
        doc(db, paths.userPrivate(uid, 'checkin')),
        (s) => {
          const until: unknown = s.data()?.snoozedUntil;
          onValue(typeof until === 'string' ? until : null);
        },
        onError,
      ),
    null,
  );
}

/** The day this person finished or skipped the first-open tour; null when never. */
export function useTourDone(uid: string): DateKey | null | undefined {
  return useListener<DateKey | null>(
    `tour|${uid}`,
    (onValue, onError) =>
      onSnapshot(
        doc(db, paths.userPrivate(uid, 'tour')),
        (s) => {
          const day: unknown = s.data()?.doneOn;
          onValue(typeof day === 'string' ? day : null);
        },
        onError,
      ),
    // When it can't be read, count it as seen: better no tour than one that keeps coming back.
    '1970-01-01',
  );
}

/** Until when the Home card "Invite <partner>" is hidden; null when it never was. */
export function usePartnerInviteHidden(uid: string): DateKey | null | undefined {
  return useListener<DateKey | null>(
    `invite|${uid}`,
    (onValue, onError) =>
      onSnapshot(
        doc(db, paths.userPrivate(uid, 'invite')),
        (s) => {
          const day: unknown = s.data()?.snoozedUntil;
          onValue(typeof day === 'string' ? day : null);
        },
        onError,
      ),
    null,
  );
}

/** "Looks like a monthly bill?" suggestions this person put off ("Not now"): key -> day. */
export function useBillHintSnoozes(uid: string): Record<string, DateKey> | undefined {
  return useListener<Record<string, DateKey>>(
    `billHints|${uid}`,
    (onValue, onError) =>
      onSnapshot(
        doc(db, paths.userPrivate(uid, 'billHints')),
        (s) => {
          const raw: unknown = s.data()?.snoozed;
          const snoozed: Record<string, DateKey> = {};
          if (raw && typeof raw === 'object') {
            for (const [key, day] of Object.entries(raw)) {
              if (typeof day === 'string') snoozed[key] = day;
            }
          }
          onValue(snoozed);
        },
        onError,
      ),
    {},
  );
}

/**
 * The months someone in the household has checked in for ('YYYY-MM'), oldest first. A month
 * whose plan was only kept for the next one ("Not now", then YES) isn't a check-in (no win).
 */
export function useCheckins(hid: string): MonthKey[] | undefined {
  return useListener<MonthKey[]>(
    `checkins|${hid}`,
    (onValue, onError) =>
      onSnapshot(
        refs.checkins(hid),
        (s) =>
          onValue(
            s.docs
              .filter((d) => d.data().kept !== true)
              .map((d) => d.id)
              .sort(),
          ),
        onError,
      ),
    [],
  );
}

/**
 * The months that need no more check-in reminders: checked in, or their plan kept for the
 * next month. Oldest first.
 */
export function useCheckinsSettled(hid: string): MonthKey[] | undefined {
  return useListener<MonthKey[]>(
    `checkinsSettled|${hid}`,
    (onValue, onError) =>
      onSnapshot(refs.checkins(hid), (s) => onValue(s.docs.map((d) => d.id).sort()), onError),
    [],
  );
}

/**
 * Home's popups this person already answered: key -> day. null when it can't be read, so a popup
 * doesn't keep coming back.
 */
export function useHomeAsked(uid: string): Record<string, DateKey> | null | undefined {
  return useListener<Record<string, DateKey> | null>(
    `homeAsks|${uid}`,
    (onValue, onError) =>
      onSnapshot(
        doc(db, paths.userPrivate(uid, 'homeAsks')),
        (s) => {
          const raw: unknown = s.data()?.asked;
          const asked: Record<string, DateKey> = {};
          if (raw && typeof raw === 'object') {
            for (const [key, day] of Object.entries(raw)) {
              if (typeof day === 'string') asked[key] = day;
            }
          }
          onValue(asked);
        },
        onError,
      ),
    null,
  );
}

/** Entries in one month, optionally of one category, newest date first. */
export function useEntriesInMonth(
  hid: string,
  month: MonthKey,
  categoryId?: string,
): Entry[] | undefined {
  return useListener<Entry[]>(
    `entriesIn|${hid}|${month}|${categoryId ?? ''}`,
    (onValue, onError) => {
      // No household id: nothing to read (Coach passes '' when notes aren't shared).
      if (!hid) {
        onValue([]);
        return () => undefined;
      }
      const q = categoryId
        ? query(
            refs.entries(hid),
            where('month', '==', month),
            where('categoryId', '==', categoryId),
          )
        : query(refs.entries(hid), where('month', '==', month));
      return onSnapshot(
        q,
        (s) =>
          onValue(
            s.docs
              .map((d) => d.data())
              // Interest MonthFin adds shows on its debt's page, not among what people logged.
              .filter((e) => !isAutoInterest(e))
              .sort((a, b) => b.date.localeCompare(a.date) || newestFirst(a, b)),
          ),
        onError,
      );
    },
    [],
  );
}

/** One entry; null when it does not exist (for example, just deleted). */
export function useEntry(hid: string, id: string): Entry | null | undefined {
  return useListener<Entry | null>(
    `entry|${hid}|${id}`,
    (onValue, onError) =>
      onSnapshot(
        refs.entry(hid, id),
        (s) => onValue(s.exists() ? (s.data() ?? null) : null),
        onError,
      ),
    null,
  );
}

function newestFirst(a: Entry, b: Entry): number {
  const time = (entry: Entry) => entry.createdAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
  return time(b) - time(a);
}

/** This person's Coach counters; null before their first question. */
export function useCoachState(uid: string): CoachState | null | undefined {
  return useListener<CoachState | null>(
    `coach|${uid}`,
    (onValue, onError) =>
      onSnapshot(refs.coach(uid), (s) => onValue(s.exists() ? (s.data() ?? null) : null), onError),
    null,
  );
}

/** Their own MonthFin Pro subscription (null: none). Read-only: the server keeps it. */
export function useOwnSubscription(uid: string): OwnSubscription | null | undefined {
  return useListener<OwnSubscription | null>(
    `subscription|${uid}`,
    (onValue, onError) =>
      onSnapshot(
        doc(db, paths.subscription(uid)),
        (s) => onValue(asOwnSubscription(s.exists() ? s.data() : undefined)),
        onError,
      ),
    null,
  );
}

/** This person's Coach chats, the most recent first. */
export function useCoachThreads(uid: string, max?: number): CoachThread[] | undefined {
  return useListener<CoachThread[]>(
    `coachThreads|${uid}|${max ?? ''}`,
    (onValue, onError) =>
      onSnapshot(
        max
          ? query(refs.coachThreads(uid), orderBy('updatedAt', 'desc'), limit(max))
          : query(refs.coachThreads(uid), orderBy('updatedAt', 'desc')),
        (s) => onValue(s.docs.map((d) => d.data())),
        onError,
      ),
    [],
  );
}

/** The messages of one Coach chat, oldest first; [] with no chat open (threadId null). */
export function useCoachMessages(uid: string, threadId: string | null): CoachMessage[] | undefined {
  return useListener<CoachMessage[]>(
    `coachMessages|${uid}|${threadId ?? ''}`,
    (onValue, onError) => {
      if (!threadId) {
        onValue([]);
        return () => undefined;
      }
      return onSnapshot(
        query(refs.coachMessages(uid, threadId), orderBy('createdAt', 'asc')),
        (s) => onValue(s.docs.map((d) => d.data())),
        onError,
      );
    },
    [],
  );
}
