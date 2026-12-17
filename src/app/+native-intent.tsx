import type { NativeIntent } from 'expo-router';

/**
 * Starting the app (or reloading it during development) always opens Home, even when the
 * app was launched by a link to another page. A link that arrives while the app is already
 * open still goes to its page.
 */
export const redirectSystemPath: NativeIntent['redirectSystemPath'] = ({ path, initial }) =>
  initial ? '/' : path;
