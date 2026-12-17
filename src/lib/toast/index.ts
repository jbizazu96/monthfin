import { useSyncExternalStore } from 'react';

// A tiny queue of short celebration messages ("New win: 7-day streak"), shown one at a time
// by <Toast /> over the tabs. Anything can call showToast; it is not React state, so effects
// can call it too.

export interface ToastMessage {
  id: number;
  title: string;
  body?: string;
}

let queue: ToastMessage[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function showToast(title: string, body?: string): void {
  queue = [...queue, { id: nextId++, title, body }];
  emit();
}

export function dismissToast(id: number): void {
  queue = queue.filter((m) => m.id !== id);
  emit();
}

/** The message to show now, if any. */
export function useCurrentToast(): ToastMessage | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => queue[0] ?? null,
  );
}
