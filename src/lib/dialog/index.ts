import { useSyncExternalStore } from 'react';

import { t } from '@/lib/i18n';

// MonthFin's one popup for questions, warnings and confirmations (Josue's rule: they look the
// same everywhere, on iOS and Android). Use these instead of React Native's Alert.alert.
//
// Anything can call showDialog / confirmDanger / showNotice / askYesNo; it is not React state.
// <DialogHost /> shows the dialog. On iOS a popup must open from the screen that is on top
// (a screen opened as a modal, or a sheet over a screen), so every Screen and every sheet has
// its own host, and only the most recently shown one (the top one) displays the dialog. The
// root layout has a last-resort host.

/** question: Save ...? · danger: delete or stop something · warning: something went wrong · info */
export type DialogTone = 'question' | 'danger' | 'warning' | 'info';

export interface DialogButton {
  label: string;
  onPress?: () => void;
}

export interface DialogOptions {
  title: string;
  message?: string;
  tone?: DialogTone;
  /** The main button (filled; red for danger). */
  confirm: DialogButton;
  /** The other button (outlined). Leave out for a plain "OK" notice. */
  cancel?: DialogButton;
  /**
   * Whether tapping outside or Android's back closes it (running `cancel`). Off for
   * Save ...? questions, which must be answered YES or NO.
   */
  dismissible?: boolean;
  /**
   * What tapping outside (or Android back) does when it shouldn't run `cancel`: two actions
   * where neither is "no" (a paid bill: Change amount / Mark as not paid). Leave out to run
   * `cancel`.
   */
  dismiss?: DialogButton;
  /**
   * Two real choices (like "Keep Dec 2027" or "Keep $400 a month"): the second button is
   * outlined green instead of red, since it isn't a NO.
   */
  choice?: boolean;
}

export interface Dialog extends DialogOptions {
  id: number;
}

let queue: Dialog[] = [];
let nextId = 1;
/** Every dialog asked since the last reset (tests read it). */
let shown: Dialog[] = [];
/** Host id → when it last became the top one. The highest number shows the dialog. */
const hosts = new Map<number, number>();
let nextHost = 1;
let order = 1;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Show a dialog (after any already showing). */
export function showDialog(options: DialogOptions): void {
  const dialog = { ...options, id: nextId++ };
  queue = [...queue, dialog];
  shown = [...shown, dialog];
  emit();
}

/** Close a dialog, then run what the tapped button does. */
export function answerDialog(id: number, button: DialogButton | undefined): void {
  queue = queue.filter((d) => d.id !== id);
  emit();
  button?.onPress?.();
}

/** "Delete this goal?": a red confirm button and Cancel. */
export function confirmDanger(options: {
  title: string;
  message?: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel?: () => void;
}): void {
  showDialog({
    tone: 'danger',
    title: options.title,
    message: options.message,
    confirm: { label: options.confirmLabel ?? t('components.delete'), onPress: options.onConfirm },
    cancel: { label: t('common.cancel'), onPress: options.onCancel },
    dismissible: true,
  });
}

/** "Export didn't work": a message with one OK button. */
export function showNotice(options: {
  title: string;
  message?: string;
  tone?: 'warning' | 'info';
  onClose?: () => void;
}): void {
  showDialog({
    tone: options.tone ?? 'info',
    title: options.title,
    message: options.message,
    confirm: { label: t('common.ok'), onPress: options.onClose },
    dismissible: true,
  });
}

/** "Save your changes?" with YES (main) and NO. Must be answered. */
export function askYesNo(options: {
  title: string;
  message?: string;
  onYes: () => void;
  onNo: () => void;
}): void {
  showDialog({
    tone: 'question',
    title: options.title,
    message: options.message,
    confirm: { label: t('common.yes'), onPress: options.onYes },
    cancel: { label: t('common.no'), onPress: options.onNo },
    dismissible: false,
  });
}

/** A new host (one per Screen or sheet). */
export function newDialogHost(): number {
  return nextHost++;
}

/**
 * The host is on top now (its screen got focus, or its sheet opened). A `fallback` host (the
 * root layout's) only shows dialogs when no other host is there.
 */
export function activateDialogHost(host: number, fallback = false): void {
  hosts.set(host, fallback ? 0 : order++);
  emit();
}

/** The host is no longer shown (its screen lost focus, or its sheet closed). */
export function deactivateDialogHost(host: number): void {
  if (hosts.delete(host)) emit();
}

function topHost(): number | null {
  let top: number | null = null;
  let best = -1;
  for (const [host, at] of hosts) {
    if (at > best) {
      best = at;
      top = host;
    }
  }
  return top;
}

/** The dialog this host should show now: only the top host shows it. */
export function useHostDialog(host: number): Dialog | null {
  return useSyncExternalStore(subscribe, () => (topHost() === host ? (queue[0] ?? null) : null));
}

/** For tests: forget every dialog (hosts stay, like the app's screens). */
export function resetDialogs(): void {
  queue = [];
  shown = [];
  emit();
}

/** For tests: what is waiting to be shown (the first one is showing). */
export function pendingDialogs(): readonly Dialog[] {
  return queue;
}

/** For tests: every dialog asked since the last reset, oldest first. */
export function shownDialogs(): readonly Dialog[] {
  return shown;
}

/** For tests: tap the button with this label on the dialog showing now. */
export function pressDialogButton(label: string): void {
  const dialog = queue[0];
  if (!dialog) throw new Error('No dialog is showing');
  const button = [dialog.confirm, dialog.cancel].find((b) => b?.label === label);
  if (!button) throw new Error(`The dialog has no "${label}" button`);
  answerDialog(dialog.id, button);
}

/** For tests: which host shows the dialog now. */
export function currentDialogHost(): number | null {
  return topHost();
}
