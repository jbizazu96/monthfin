import { router, type Href } from 'expo-router';

/**
 * Back, or (when the page was opened straight from a link or notification, with nothing
 * behind it) to `fallback` instead. A plain router.back() there shows a "GO_BACK was not
 * handled" error.
 */
export function goBack(fallback: Href = '/profile'): void {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
