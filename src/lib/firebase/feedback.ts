import { addDoc, collection, serverTimestamp } from '@react-native-firebase/firestore';

import type { DeviceInfo, Language } from '@/types';

import { db } from './app';
import { reportWriteError } from './errors';
import { paths } from './paths';

export type FeedbackKind = 'problem' | 'idea' | 'other';

/**
 * Send feedback (Profile -> Help): the message goes to the MonthFin team's inbox on the admin
 * dashboard, with the app version and phone so a problem can be checked. Works offline: it
 * goes out when the phone is back online.
 */
export function sendFeedback(
  uid: string,
  message: { kind: FeedbackKind; text: string; language: Language; device: DeviceInfo | null },
): void {
  addDoc(collection(db, paths.feedback()), {
    uid,
    kind: message.kind,
    text: message.text,
    status: 'new',
    createdAt: serverTimestamp(),
    language: message.language,
    ...(message.device ? { device: message.device } : {}),
  }).catch(reportWriteError('sendFeedback'));
}
