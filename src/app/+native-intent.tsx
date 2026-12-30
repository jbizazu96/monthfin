import type { NativeIntent } from 'expo-router';

import { appLinkRoute, isAppLink } from '@/lib/appLinks';

/**
 * Starting the app (or reloading it during development) opens Home, even when the app was
 * launched by a monthfin:// link to another page. A monthfin.app link (https) opens its page
 * whether the app was closed or open, through the allowed list in `appLinkRoute`. Any other link
 * that arrives while the app is open still goes to its page.
 */
export const redirectSystemPath: NativeIntent['redirectSystemPath'] = ({ path, initial }) => {
  if (isAppLink(path)) return appLinkRoute(path);
  return initial ? '/' : path;
};
