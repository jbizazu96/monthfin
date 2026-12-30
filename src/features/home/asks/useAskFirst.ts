import { useEffect, useRef, useSyncExternalStore } from 'react';

import { useHomeAsked } from '@/lib/firebase';

import { askState, type AskKind } from './logic';

/** One question for Home's popup. Its card shows only after the popup was answered. */
export interface HomeAsk {
  kind: AskKind;
  /** What it is about; the same key is only asked once per person ("checkin-2026-12"). */
  key: string;
  title: string;
  message: string;
  /** The button that does it ("Start check-in"). The other one is always "Later". */
  confirmLabel: string;
  onConfirm: () => void;
}

// The popups waiting, kept in memory: each card on Home adds its own, <HomeAsks /> shows one.
let waiting: readonly { kind: AskKind; key: string; read: () => HomeAsk | null }[] = [];
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function useWaitingAsks() {
  return useSyncExternalStore(subscribe, () => waiting);
}

/**
 * Used by a Home card: asks its question in a popup first (Josue's rule), and answers whether
 * the card should show now. Give null when there is nothing to ask.
 */
export function useAskFirst(uid: string, ask: HomeAsk | null): boolean {
  const asked = useHomeAsked(uid);
  const state = ask ? askState(ask.key, asked) : 'wait';
  const kind = ask?.kind;
  const key = ask?.key;

  // The popup reads the newest words and action when it opens.
  const latest = useRef(ask);
  useEffect(() => {
    latest.current = ask;
  });

  useEffect(() => {
    if (state !== 'popup' || !kind || !key) return;
    const item = { kind, key, read: () => latest.current };
    waiting = [...waiting, item];
    notify();
    return () => {
      waiting = waiting.filter((other) => other !== item);
      notify();
    };
  }, [state, kind, key]);

  return state === 'card';
}
