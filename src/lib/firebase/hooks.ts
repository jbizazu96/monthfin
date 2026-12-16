import { onSnapshot } from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';

import type { RecurringItem, ReminderSettings } from '@/types';

import { refs } from './paths';

// Small typed hooks that keep a Firestore listener open while a screen is mounted.
// `undefined` means still loading.

interface Keyed<T> {
  key: string;
  value: T;
}

/** All recurring items of the household (paychecks, bills, debt payments). */
export function useRecurring(hid: string): RecurringItem[] | undefined {
  const [state, setState] = useState<Keyed<RecurringItem[]> | null>(null);
  useEffect(
    () =>
      onSnapshot(
        refs.recurring(hid),
        (snapshot) => setState({ key: hid, value: snapshot.docs.map((d) => d.data()) }),
        () => setState({ key: hid, value: [] }),
      ),
    [hid],
  );
  return state?.key === hid ? state.value : undefined;
}

/** This person's reminder choices; null when they never saved any. */
export function useReminderSettings(uid: string): ReminderSettings | null | undefined {
  const [state, setState] = useState<Keyed<ReminderSettings | null> | null>(null);
  useEffect(
    () =>
      onSnapshot(
        refs.reminders(uid),
        (snapshot) =>
          setState({ key: uid, value: snapshot.exists() ? (snapshot.data() ?? null) : null }),
        () => setState({ key: uid, value: null }),
      ),
    [uid],
  );
  return state?.key === uid ? state.value : undefined;
}
