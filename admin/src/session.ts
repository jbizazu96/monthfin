// Small things the dashboard remembers in the browser about the login itself (never any data):
// when the admin last did something (for the 30-minute idle logout, shared by every tab), why
// they were logged out (shown on Log in), and that a login just happened (so it's written to
// the login log once).

/** Logged out after this long without a click, key or scroll, in every tab. */
export const IDLE_MS = 30 * 60 * 1000;
/** "Still there?" shows this long before. */
export const IDLE_WARNING_MS = 60 * 1000;

const ACTIVE_KEY = 'monthfin-admin.last-active';
const REASON_KEY = 'monthfin-admin.logout-reason';
const FRESH_KEY = 'monthfin-admin.fresh-login';

export function markActive(now = Date.now()): void {
  localStorage.setItem(ACTIVE_KEY, String(now));
}

export function lastActive(): number {
  return Number(localStorage.getItem(ACTIVE_KEY)) || 0;
}

/** True when nothing happened in any tab for IDLE_MS (a login that never marked counts as fresh). */
export function idleTooLong(now = Date.now()): boolean {
  const last = lastActive();
  return last > 0 && now - last >= IDLE_MS;
}

export const IDLE_REASON = 'You were logged out after 30 minutes without activity.';

export function setLogoutReason(reason: string): void {
  sessionStorage.setItem(REASON_KEY, reason);
}

/** The reason, once: Log in shows it, then it's gone. */
export function takeLogoutReason(): string | undefined {
  const reason = sessionStorage.getItem(REASON_KEY) ?? undefined;
  sessionStorage.removeItem(REASON_KEY);
  return reason;
}

export function markFreshLogin(): void {
  sessionStorage.setItem(FRESH_KEY, '1');
  markActive();
}

export function isFreshLogin(): boolean {
  return sessionStorage.getItem(FRESH_KEY) === '1';
}

export function clearFreshLogin(): void {
  sessionStorage.removeItem(FRESH_KEY);
}
