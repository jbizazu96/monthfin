import { useSyncExternalStore } from 'react';

// An invite code that arrived with a monthfin.app/join/<code> link (build 16). Kept in memory
// until the person can use it: signed out, Log in's "Joining with a code" page shows it; once they
// have an account and no household, the Join page opens with it typed in (`InviteLinkWatcher`).

let pending: string | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function setPendingInvite(code: string): void {
  pending = code;
  emit();
}

/** Hand the code over (the Join page fills its boxes with it) and forget it. */
export function takePendingInvite(): string | null {
  const code = pending;
  if (code !== null) {
    pending = null;
    emit();
  }
  return code;
}

export function clearPendingInvite(): void {
  takePendingInvite();
}

export function usePendingInvite(): string | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => pending,
  );
}
