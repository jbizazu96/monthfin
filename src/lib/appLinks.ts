// monthfin.app links (build 16): https://monthfin.app/<page> opens that page of MonthFin when the
// app is installed (iOS reads monthfin.app/.well-known/apple-app-site-association, from
// app-links/). Only the pages below can be opened this way; any other address opens Home, so a
// link from outside can never reach a page that changes something without the person's taps.

export const APP_LINK_HOST = 'monthfin.app';

/** monthfin.app path → the app's route. Keep in step with CLAUDE.md ("monthfin.app links"). */
const PAGES: Record<string, string> = {
  '/': '/',
  '/home': '/',
  '/add': '/add',
  '/activity': '/activity',
  '/bills': '/bills',
  '/paychecks': '/paychecks',
  '/goals': '/goals',
  '/debts': '/accounts',
  '/wins': '/wins',
  '/entries': '/entries',
  '/checkin': '/checkin/recap',
  '/coach': '/coach',
  '/plan': '/plan',
  '/year-review': '/year-review',
  '/reminders': '/settings/reminders',
  '/household': '/settings/invite',
  '/profile': '/profile',
};

/** Query values each page may receive from a link (anything else is dropped). */
const PARAMS: Record<string, string[]> = {
  // Coach only fills the question box from a link; it never sends it (see Coach → Links).
  '/coach': ['q'],
  '/entries': ['month'],
  '/year-review': ['year'],
};

/** Whether `url` is a monthfin.app web link (https, monthfin.app or www.monthfin.app). */
export function isAppLink(url: string): boolean {
  return /^https:\/\/(www\.)?monthfin\.app(\/|\?|#|$)/i.test(url);
}

/** Invite codes: 6 of these characters (no 0/O/1/I/L), like createInvite makes them. */
const INVITE = /^\/JOIN\/([23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6})\/?$/;

/** The invite code in a monthfin.app/join/<code> link, or null. */
export function inviteCodeFromLink(url: string): string | null {
  try {
    const match = INVITE.exec(new URL(url).pathname.toUpperCase());
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

/** The route a monthfin.app link opens: its page with its allowed params, or Home. */
export function appLinkRoute(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return '/';
  }
  const path = parsed.pathname.replace(/\/+$/, '').toLowerCase() || '/';
  const route = PAGES[path];
  if (!route) return '/';
  const keep = PARAMS[path] ?? [];
  const query = keep
    .map((key) => [key, parsed.searchParams.get(key)] as const)
    .filter((pair): pair is readonly [string, string] => !!pair[1])
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join('&');
  return query ? `${route}?${query}` : route;
}
