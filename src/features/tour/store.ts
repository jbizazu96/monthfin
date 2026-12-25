import { useCallback, useSyncExternalStore, type ComponentRef, type RefObject } from 'react';
import type { View } from 'react-native';

import type { Rect, TourTarget } from './logic';

/** A view on screen (what a View's ref holds). */
export type TourView = ComponentRef<typeof View>;

// What the tour needs from other parts of the app, kept in memory (no React context, so the
// tab bar, the + and Home can each register without being wrapped in anything).

type Listener = () => void;
const listeners = new Set<Listener>();
const notify = () => listeners.forEach((listener) => listener());
const subscribe = (listener: Listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

// ---- Places the tour can light up, measured when their step shows ----

const targets = new Map<TourTarget, RefObject<TourView | null>>();

/** Give the tour a place to point at (the money card, the + button, a tab). */
export function registerTourTarget(name: TourTarget, ref: RefObject<TourView | null>): () => void {
  targets.set(name, ref);
  return () => {
    if (targets.get(name) === ref) targets.delete(name);
  };
}

const callbackRefs = new Map<TourTarget, (view: TourView | null) => void>();

/**
 * The same, as a ref callback for a view that can't be wrapped (a tab button, the +). Stable per
 * name, so React doesn't register it again on every render.
 */
export function tourRef(name: TourTarget): (view: TourView | null) => void {
  let callback = callbackRefs.get(name);
  if (!callback) {
    callback = (view) => {
      if (view) targets.set(name, { current: view });
      else targets.delete(name);
    };
    callbackRefs.set(name, callback);
  }
  return callback;
}

/** Where a place is on screen right now, or null when it isn't there. */
export function measureTourTarget(name: TourTarget): Promise<Rect | null> {
  const view = targets.get(name)?.current;
  if (!view) return Promise.resolve(null);
  return new Promise((resolve) =>
    view.measureInWindow((x, y, width, height) =>
      resolve(width > 0 && height > 0 ? { x, y, width, height } : null),
    ),
  );
}

// ---- Something else on screen first (the payday popup): the tour waits ----

let blocked = false;

export function setTourBlocked(value: boolean): void {
  if (blocked === value) return;
  blocked = value;
  notify();
}

export function useTourBlocked(): boolean {
  return useSyncExternalStore(subscribe, () => blocked);
}

// ---- Finished or skipped in this session ----

// Kept in memory too, so the tour never comes back while the app runs, even when saving
// `private/tour` fails or hasn't reached the server yet.
const finishedFor = new Set<string>();

export function markTourFinished(uid: string): void {
  finishedFor.add(uid);
  notify();
}

export function useTourFinished(uid: string): boolean {
  return useSyncExternalStore(subscribe, () => finishedFor.has(uid));
}

// ---- "Take the tour again" (Profile → Help) ----

let requested = false;

/** Ask Home to play the tour (it opens Home first). */
export function requestTour(): void {
  requested = true;
  notify();
}

/** Whether a replay was asked for, and a way to say it started. */
export function useTourRequest(): { requested: boolean; started: () => void } {
  const value = useSyncExternalStore(subscribe, () => requested);
  const started = useCallback(() => {
    requested = false;
    notify();
  }, []);
  return { requested: value, started };
}
