import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from '@react-native-firebase/firestore';
import { Platform } from 'react-native';

import type { AlertLevel, AlertRecord } from '@/lib/notifications/budgetAlerts';

import { db } from './app';
import { paths } from './paths';

const alertsDoc = (uid: string) => doc(db, paths.userPrivate(uid, 'alerts'));

/** Which over-budget heads-ups this person already got this month; null if none yet. */
export async function readAlertRecord(uid: string): Promise<AlertRecord | null> {
  const snapshot = await getDoc(alertsDoc(uid));
  const data = snapshot.data();
  if (!data || typeof data.month !== 'string') return null;
  const levels: Record<string, AlertLevel> = {};
  for (const [id, level] of Object.entries((data.levels ?? {}) as Record<string, unknown>)) {
    if (level === 'near' || level === 'full' || level === 'over') levels[id] = level;
  }
  return { month: data.month, levels };
}

/** Not awaited by callers: works offline. */
export function saveAlertRecord(uid: string, record: AlertRecord): Promise<void> {
  return setDoc(alertsDoc(uid), record);
}

/** Forget what was sent, so turning heads-ups back on starts quietly from where things are. */
export function resetAlertRecord(uid: string): Promise<void> {
  return deleteDoc(alertsDoc(uid));
}

/** Remember this phone's push token, so the server can reach it (partner activity). */
export function savePushToken(uid: string, token: string): Promise<void> {
  return setDoc(doc(collection(db, paths.pushTokens(uid)), token), {
    platform: Platform.OS,
    updatedAt: serverTimestamp(),
  });
}

/** On log out: this phone should stop getting this person's notifications. */
export function deletePushToken(uid: string, token: string): Promise<void> {
  return deleteDoc(doc(collection(db, paths.pushTokens(uid)), token));
}
