import { useEffect } from 'react';

import { updateDevice } from '@/lib/firebase';
import { useSession } from '@/lib/session';

import { currentDevice } from './current';
import { sameDevice } from './logic';

/**
 * Keeps the app version and phone model on the profile (users/{uid}.device), so support can
 * see what someone is using when they write in. No amounts, no ids, nothing else about the
 * phone. Renders nothing; sits inside SessionProvider in the root layout.
 */
/** What this app session already tried to save, so a refused write is never retried in a loop. */
const tried = new Set<string>();

export function DeviceSync() {
  const { user, profile } = useSession();
  const uid = user?.uid;
  const saved = profile?.device;
  const hasProfile = !!profile;

  useEffect(() => {
    if (!uid || !hasProfile) return;
    const now = currentDevice();
    if (!now || sameDevice(saved, now)) return;
    // A refused write puts the old value back, which would run this again: try once a session.
    const key = `${uid}|${now.app}|${now.platform}|${now.os}|${now.model}`;
    if (tried.has(key)) return;
    tried.add(key);
    updateDevice(uid, now);
  }, [uid, hasProfile, saved]);

  return null;
}
