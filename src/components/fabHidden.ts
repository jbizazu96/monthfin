import { useSyncExternalStore } from 'react';

/**
 * Activity's Calendar and Trends views are read only, so the + steps aside there (Josue's
 * request). Activity says which view it shows; the + (AppleFab, TabBar) reads it only while
 * Activity is the open tab, so other tabs keep their +.
 */
let activityReadOnly = false;
const listeners = new Set<() => void>();

export function setActivityReadOnly(value: boolean): void {
  if (activityReadOnly === value) return;
  activityReadOnly = value;
  listeners.forEach((listener) => listener());
}

export function useActivityReadOnly(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => activityReadOnly,
  );
}
