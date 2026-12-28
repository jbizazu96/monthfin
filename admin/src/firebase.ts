import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFunctions, httpsCallable } from 'firebase/functions';

// The project's web settings (Firebase console -> Project settings -> Your apps -> MonthFin
// Admin). They aren't secrets: access is decided by the `admins` list on the server.
const app = initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
});

export const auth = getAuth(app);
const functions = getFunctions(app, 'us-central1');

/** Calls one of the admin Cloud Functions (they check the `admins` list first). */
export async function call<T>(name: string, data: Record<string, unknown> = {}): Promise<T> {
  try {
    const result = await httpsCallable(functions, name, { timeout: 120_000 })(data);
    return result.data as T;
  } catch (error) {
    needsTwoStep(error, name);
    throw error;
  }
}

const RELOAD_KEY = 'monthfin-admin.two-step-reload';

/**
 * The server wants a login with the authenticator code (a login from before two-step, or an
 * old copy of the dashboard): reload, so the login check shows the setup or code screen
 * instead of empty pages. At most once a minute, so it can never loop.
 */
function needsTwoStep(error: unknown, name: string) {
  const reason = (error as { details?: { reason?: unknown } }).details?.reason;
  if (reason !== 'two-step' || name === 'adminMe') return;
  const last = Number(sessionStorage.getItem(RELOAD_KEY)) || 0;
  if (Date.now() - last < 60_000) return;
  sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  window.location.reload();
}

/** A Firebase error as a plain sentence for the dashboard. */
export function errorText(error: unknown): string {
  const code = (error as { code?: string }).code ?? '';
  const message = (error as { message?: string }).message ?? '';
  if (code === 'functions/permission-denied') return message || 'No access.';
  if (code === 'functions/unavailable' || code === 'auth/network-request-failed') {
    return 'No connection to MonthFin. Check the internet and try again.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    code === 'auth/invalid-email'
  ) {
    return 'That email and password don’t match an admin login.';
  }
  if (code === 'auth/too-many-requests') return 'Too many tries. Wait a few minutes.';
  if (code === 'auth/invalid-verification-code' || code === 'auth/invalid-totp-code') {
    return 'That code didn’t work. Type the 6 numbers your authenticator app shows now.';
  }
  if (code === 'auth/user-disabled') return 'This login is paused.';
  if (code === 'auth/requires-recent-login') {
    return 'For safety, log out and log in again, then set up the app.';
  }
  if (code === 'auth/unverified-email') return 'Confirm your email first.';
  if (
    code === 'auth/missing-multi-factor-session' ||
    code === 'auth/invalid-multi-factor-session'
  ) {
    return 'That took too long. Log in again.';
  }
  // Plain words only: never a status code like "[400]" at the end.
  return message.replace(/\s*\[\d{3}\]\s*$/, '') || 'Something went wrong. Try again.';
}
