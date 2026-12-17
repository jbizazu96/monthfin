import { getApp } from '@react-native-firebase/app';
import { getIdToken } from '@react-native-firebase/auth';

import { auth } from './app';

// Calls the MonthFin Cloud Functions (functions/src/index.ts) over HTTPS, using the standard
// "callable" format: POST { data } with the person's sign-in token, answer { result } or
// { error }. This needs no extra package in the app. These calls need the internet.

const REGION = 'us-central1';

export class FunctionError extends Error {}

const OFFLINE = 'You need to be online for this. Check your connection and try again.';

async function callFunction<T>(name: string, data: Record<string, unknown> = {}): Promise<T> {
  const user = auth.currentUser;
  if (!user) throw new FunctionError('Please sign in first.');
  const projectId = getApp().options.projectId;
  let response: Response;
  try {
    const token = await getIdToken(user);
    response = await fetch(`https://${REGION}-${projectId}.cloudfunctions.net/${name}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ data }),
    });
  } catch {
    throw new FunctionError(OFFLINE);
  }
  const body: unknown = await response.json().catch(() => null);
  return readAnswer<T>(body);
}

/** The answer of a callable function, or its friendly error message as a FunctionError. */
export function readAnswer<T>(body: unknown): T {
  if (body && typeof body === 'object') {
    if ('result' in body) return (body as { result: T }).result;
    if ('error' in body) {
      const message = (body as { error?: { message?: unknown } }).error?.message;
      throw new FunctionError(
        typeof message === 'string' && message !== 'INTERNAL'
          ? message
          : 'Something went wrong. Please try again.',
      );
    }
  }
  throw new FunctionError('Something went wrong. Please try again.');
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

/**
 * Delete the signed-in account (and the household's data if they are its only member).
 * Sign out after it succeeds.
 */
export function deleteAccount(): Promise<{ deleted: boolean }> {
  return callFunction('deleteAccount');
}
