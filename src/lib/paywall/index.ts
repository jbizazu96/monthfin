// Read only without a plan (Josue's rule, Dec 26, 2026): after the free trial, someone with no
// plan can still look at everything, export and delete their account, but adding or changing
// anything opens the plans (the paywall) instead. Pure state, no React Navigation or Firebase:
// WriteLockSync (tabs layout) sets the lock, the root layout registers how to open the paywall,
// and the write helpers in src/lib/firebase call `paywallInstead()` first.
import { useSyncExternalStore } from 'react';

import type { ProPlanId } from '@/lib/plans';

const listeners = new Set<() => void>();
function changed(): void {
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

let locked = false;

/** Set by WriteLockSync from the person's plan. */
export function setWriteLocked(value: boolean): void {
  if (locked === value) return;
  locked = value;
  changed();
}

/** writeLocked() that re-renders when it changes. */
export function useWriteLocked(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => locked,
    () => false,
  );
}

/** True while adding or changing things needs a plan. */
export function writeLocked(): boolean {
  return locked;
}

let opener: (() => void) | null = null;

/** The root layout registers how the paywall opens (a page over the current one). */
export function setPaywallOpener(open: (() => void) | null): void {
  opener = open;
}

/**
 * Opens the plans. A little later, so a page that closes itself after a tap (a sheet, Quick
 * add) closes first and doesn't close the paywall with it.
 */
export function openPaywall(): void {
  setTimeout(() => opener?.(), 400);
}

/**
 * Call first in anything that adds or changes budget data: true (and the plans open) when
 * there's no plan, so the caller stops there.
 */
export function paywallInstead(): boolean {
  if (!locked) return false;
  openPaywall();
  return true;
}

/** A purchase this session: the server's copy of the plan follows within seconds. */
let bought: { plan: ProPlanId; at: number } | null = null;
const BOUGHT_FOR_MS = 15 * 60 * 1000;

export function markJustBought(plan: ProPlanId, now: number = Date.now()): void {
  bought = { plan, at: now };
  locked = false;
  changed();
}

/** The plan bought on this phone in the last 15 minutes, or null. */
export function justBought(now: number = Date.now()): ProPlanId | null {
  return bought && now - bought.at < BOUGHT_FOR_MS ? bought.plan : null;
}

/** justBought() that re-renders when a purchase goes through. */
export function useJustBought(): ProPlanId | null {
  return useSyncExternalStore(
    subscribe,
    () => justBought(),
    () => null,
  );
}
