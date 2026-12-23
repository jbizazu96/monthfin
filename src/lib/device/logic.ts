import type { DeviceInfo } from '@/types';

/** Firestore's rule allows up to 40 characters for each part. */
const MAX = 40;
const clip = (value: string | null | undefined) => (value ?? '').trim().slice(0, MAX);

/**
 * The app version and phone, as saved on the profile for support (the admin dashboard shows
 * "MonthFin 1.2.0 · iPhone 15 (iOS 18.2)"). Null when the app version isn't known.
 */
export function deviceInfo(input: {
  version: string | null | undefined;
  platform: string;
  osVersion: string | null | undefined;
  model: string | null | undefined;
}): DeviceInfo | null {
  const app = clip(input.version);
  if (!app || (input.platform !== 'ios' && input.platform !== 'android')) return null;
  return { app, platform: input.platform, os: clip(input.osVersion), model: clip(input.model) };
}

/** True when the profile already has this device (nothing to write). */
export function sameDevice(saved: DeviceInfo | undefined, now: DeviceInfo): boolean {
  return (
    !!saved &&
    saved.app === now.app &&
    saved.platform === now.platform &&
    saved.os === now.os &&
    saved.model === now.model
  );
}
