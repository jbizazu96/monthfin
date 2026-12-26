import { getApp } from '@react-native-firebase/app';
import { getIdToken } from '@react-native-firebase/auth';

import { currentLanguage, t } from '@/lib/i18n';
import type { CoachChart, CoachLink } from '@/types';

import { auth } from './app';

// Calls the MonthFin Cloud Functions (functions/src/index.ts) over HTTPS, using the standard
// "callable" format: POST { data } with the person's sign-in token, answer { result } or
// { error }. This needs no extra package in the app. These calls need the internet.

const REGION = 'us-central1';

/**
 * A friendly message, plus what went wrong for screens that react to it: `status` is the
 * function's error status (like 'RESOURCE_EXHAUSTED'), or 'OFFLINE' when it couldn't be reached;
 * `reason` comes from the function's details (askCoach: 'paywall', 'month-cap' or 'daily-cap').
 */
export class FunctionError extends Error {
  constructor(
    message: string,
    readonly status: string = 'UNKNOWN',
    readonly reason?: string,
  ) {
    super(message);
  }
}

async function callFunction<T>(
  name: string,
  data: Record<string, unknown> = {},
  { signedOut = false }: { signedOut?: boolean } = {},
): Promise<T> {
  const user = auth.currentUser;
  if (!user && !signedOut) throw new FunctionError(t('auth.errors.signInFirst'));
  const projectId = getApp().options.projectId;
  let response: Response;
  try {
    // A function anyone may call (like "Forgot password?") goes without a sign-in token.
    const token = user ? await getIdToken(user) : null;
    response = await fetch(`https://${REGION}-${projectId}.cloudfunctions.net/${name}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      // The app's language, so the server's messages (and emails it sends now) are in it.
      body: JSON.stringify({ data: { ...data, lang: currentLanguage() } }),
    });
  } catch {
    throw new FunctionError(t('common.needOnline'), 'OFFLINE');
  }
  const body: unknown = await response.json().catch(() => null);
  return readAnswer<T>(body);
}

/** The answer of a callable function, or its friendly error message as a FunctionError. */
export function readAnswer<T>(body: unknown): T {
  if (body && typeof body === 'object') {
    if ('result' in body) return (body as { result: T }).result;
    if ('error' in body) {
      const error = (body as { error?: { message?: unknown; status?: unknown; details?: unknown } })
        .error;
      const message = error?.message;
      const details = error?.details;
      const reason =
        details && typeof details === 'object' && 'reason' in details
          ? String((details as { reason: unknown }).reason)
          : undefined;
      throw new FunctionError(
        typeof message === 'string' && message !== 'INTERNAL' ? message : t('auth.errors.generic'),
        typeof error?.status === 'string' ? error.status : 'UNKNOWN',
        reason,
      );
    }
  }
  throw new FunctionError(t('auth.errors.generic'));
}

export interface Invite {
  code: string;
  /** When it stops working, in milliseconds. */
  expiresAt: number;
}

/** The household's invite code (the current one if it still has a day left, else a new one). */
export function createInvite(): Promise<Invite> {
  return callFunction<Invite>('createInvite');
}

/** Join a household with an invite code. The session moves to Home once the profile updates. */
export function joinHousehold(code: string, name: string): Promise<{ householdId: string }> {
  return callFunction('joinHousehold', { code, name });
}

/** The owner removes someone from the household (their entries stay). */
export function removeMember(memberId: string): Promise<{ removed: boolean }> {
  return callFunction('removeMember', { memberId });
}

/** "Confirm your email" email (sent from verify@monthfin.com through Resend). */
export function sendVerifyEmail(): Promise<{ sent: boolean }> {
  return callFunction('sendVerifyEmail');
}

/**
 * "Forgot password?": a reset email (from reset@monthfin.com). The answer is the same whether
 * or not the email has an account.
 */
export function sendPasswordReset(email: string): Promise<{ ok: boolean }> {
  return callFunction('sendPasswordReset', { email: email.trim() }, { signedOut: true });
}

/**
 * The app showed "Something went wrong": counted on the dashboard by phone and app version.
 * Nothing else is sent (no error text, no screen, no budget). Never throws.
 */
export function reportCrash(platform: string, app: string | null): void {
  if (!app) return;
  callFunction('appCrashed', { platform, app }, { signedOut: true }).catch(() => undefined);
}

/** "Your password was changed" email, after changing it in the app (same as the reset page). */
export function tellPasswordChanged(email: string): Promise<{ ok: boolean }> {
  return callFunction('passwordChanged', { email }, { signedOut: true });
}

/**
 * Delete the signed-in account (and the household's data if they are its only member).
 * Sign out after it succeeds.
 */
export function deleteAccount(): Promise<{ deleted: boolean }> {
  return callFunction('deleteAccount');
}

export interface CoachAnswer {
  threadId: string;
  answer: string;
  /** A bar chart, when Coach drew one. */
  chart: CoachChart | null;
  /** A MonthFin page to read more (a guide, Help, Privacy or Terms), or null. */
  link: CoachLink | null;
  /** Questions left: free ones, and today's (Coach Pro). */
  left: { plan: 'free' | 'pro'; freeLeft: number; todayLeft: number };
}

export interface CoachQuestion {
  /** The chat to add to; leave out to start a new one. */
  threadId?: string;
  question: string;
  /** buildCoachSummary text: totals and names only. */
  summary: string;
  /** The phone's time zone, for "questions today". */
  timeZone: string;
}

/** Ask Coach (the askCoach function sends the question and summary to Claude). */
export function askCoach(question: CoachQuestion): Promise<CoachAnswer> {
  return callFunction<CoachAnswer>('askCoach', { ...question });
}
