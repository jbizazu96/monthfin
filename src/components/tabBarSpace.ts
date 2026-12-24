import { useSyncExternalStore } from 'react';

// The tab bar floats over the tab pages, which scroll under it. Its height (with the +
// button) is shared here, so pages leave that much room at the bottom: useTabBarSpace().
// Kept apart from TabBar so screens don't load its animation code (Jest can't run it).
let barHeight = 0;
const listeners = new Set<() => void>();

export function setBarHeight(height: number) {
  const rounded = Math.round(height);
  if (rounded === barHeight) return;
  barHeight = rounded;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The room the floating tab bar takes at the bottom of a tab page (0 outside the tabs). */
export function useTabBarSpace(): number {
  return useSyncExternalStore(subscribe, () => barHeight);
}
