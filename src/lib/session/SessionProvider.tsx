import { getIdToken, onAuthStateChanged, reload, type User } from '@react-native-firebase/auth';
import { onSnapshot } from '@react-native-firebase/firestore';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { auth, refs } from '@/lib/firebase';
import type { Household, UserProfile } from '@/types';

/**
 * Where the person is in the app:
 * - loading: waiting for Firebase to say who is signed in (splash stays up)
 * - signedOut: show Welcome / Create account
 * - needsEmail: signed in with email and password, but the email isn't confirmed yet
 *   ("Check your email"; Apple and Google confirm the email themselves)
 * - needsHousehold: signed in, but no household yet ("Who is this budget for?")
 * - onboarding: household exists, steps 1-4 not finished
 * - ready: the main tabs
 */
export type SessionStatus =
  'loading' | 'signedOut' | 'needsEmail' | 'needsHousehold' | 'onboarding' | 'ready';

export interface Session {
  status: SessionStatus;
  user: User | null;
  profile: UserProfile | null;
  household: Household | null;
  /**
   * Ask Firebase again whether the email is confirmed (after a tap on the email's link).
   * Resolves true when it is; the status then moves on by itself.
   */
  recheckEmail: () => Promise<boolean>;
  /**
   * Run sign-up (which signs in for a moment, then out again) while the app stays on the sign-up
   * page, so "Check your email" doesn't flash in between.
   */
  whileSigningUp: <T>(task: () => Promise<T>) => Promise<T>;
}

const SessionContext = createContext<Session | null>(null);

// `undefined` means "still loading"; `null` means "loaded, does not exist".
type Loadable<T> = T | null | undefined;

/** A snapshot result tagged with the id it belongs to, so a stale one is never shown. */
interface Keyed<T> {
  id: string;
  data: T | null;
}

/** Listen to one document; returns undefined until the first result for this id arrives. */
function useDocument<T>(
  id: string | null | undefined,
  subscribe: (id: string, onData: (data: T | null) => void) => () => void,
): Loadable<T> {
  const [state, setState] = useState<Keyed<T> | null>(null);
  useEffect(() => {
    if (!id) return;
    return subscribe(id, (data) => setState({ id, data }));
  }, [id, subscribe]);
  if (!id) return null;
  return state?.id === id ? state.data : undefined;
}

const subscribeProfile = (uid: string, onData: (data: UserProfile | null) => void) =>
  onSnapshot(
    refs.user(uid),
    (snapshot) => onData(snapshot.exists() ? (snapshot.data() ?? null) : null),
    () => onData(null),
  );

/** How many times to listen again after "permission denied" before giving up. */
const HOUSEHOLD_RETRIES = 5;

/**
 * Listen to the household. Right after "Continue" creates it, the server can answer
 * "permission denied" because the new household (and with it the membership the rules
 * check) has not finished saving there yet. A failed listener stops for good, so listen
 * again a few times, a little later each time. If it still fails (for example, removed from
 * the household), treat it as no household.
 */
const subscribeHousehold = (hid: string, onData: (data: Household | null) => void) => {
  let unsubscribe = () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  const listen = () => {
    unsubscribe = onSnapshot(
      refs.household(hid),
      (snapshot) => {
        failures = 0;
        onData(snapshot.exists() ? (snapshot.data() ?? null) : null);
      },
      () => {
        failures += 1;
        if (failures > HOUSEHOLD_RETRIES) {
          onData(null);
          return;
        }
        timer = setTimeout(listen, 500 * failures);
      },
    );
  };
  listen();
  return () => {
    if (timer) clearTimeout(timer);
    unsubscribe();
  };
};

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Loadable<User>>(undefined);
  useEffect(() => onAuthStateChanged(auth, (next) => setUser(next)), []);

  // Firebase doesn't tell the app when the email's link is tapped (in a browser): reloading
  // the user is the only way to learn it, and that doesn't re-render. So remember the answer.
  const [confirmedUid, setConfirmedUid] = useState<string | null>(null);
  const recheckEmail = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) return false;
    await reload(current).catch(() => undefined);
    const confirmed = auth.currentUser?.emailVerified ?? false;
    if (confirmed) {
      // A fresh sign-in token, so the server sees the confirmed email too.
      await getIdToken(current, true).catch(() => undefined);
      setConfirmedUid(current.uid);
    }
    return confirmed;
  }, []);

  const [signingUp, setSigningUp] = useState(false);
  const whileSigningUp = useCallback(async <T,>(task: () => Promise<T>) => {
    setSigningUp(true);
    try {
      return await task();
    } finally {
      setSigningUp(false);
    }
  }, []);

  const emailOk = user ? !needsEmail(user) || confirmedUid === user.uid : true;
  const profile = useDocument(user && emailOk ? user.uid : null, subscribeProfile);
  const household = useDocument(profile?.householdId, subscribeHousehold);

  const value = useMemo<Session>(() => {
    const status = signingUp
      ? 'signedOut'
      : emailOk
        ? getStatus(user, profile, household)
        : 'needsEmail';
    return {
      status,
      user: user ?? null,
      profile: profile ?? null,
      household: household ?? null,
      recheckEmail,
      whileSigningUp,
    };
  }, [user, signingUp, emailOk, profile, household, recheckEmail, whileSigningUp]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/** Email-and-password accounts must confirm their email before using the app. */
function needsEmail(user: User): boolean {
  return !user.emailVerified && user.providerData.some((p) => p.providerId === 'password');
}

function getStatus(
  user: Loadable<User>,
  profile: Loadable<UserProfile>,
  household: Loadable<Household>,
): SessionStatus {
  if (user === undefined) return 'loading';
  if (user === null) return 'signedOut';
  if (profile === undefined) return 'loading';
  if (!profile?.householdId) return 'needsHousehold';
  if (household === undefined) return 'loading';
  if (household === null) return 'needsHousehold';
  return profile.onboardedAt ? 'ready' : 'onboarding';
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession must be used inside <SessionProvider>');
  return session;
}

export interface HouseholdSession {
  user: User;
  profile: UserProfile;
  household: Household;
}

/**
 * For screens that need a signed-in user with a household (onboarding steps, tabs).
 * Returns null for the brief moment during sign-out before the router moves away;
 * screens render nothing then.
 */
export function useHousehold(): HouseholdSession | null {
  const { user, profile, household } = useSession();
  if (!user || !profile || !household) return null;
  return { user, profile, household };
}
