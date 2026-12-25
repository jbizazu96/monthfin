import { doc, setDoc } from '@react-native-firebase/firestore';

import type { DateKey } from '@/types';

import { db } from './app';
import { paths } from './paths';

/**
 * The first-open tour was finished or skipped today, so it doesn't show again on any of this
 * person's phones (Profile's "Take the tour again" still plays it). Not awaited by screens.
 */
export function markTourDone(uid: string, today: DateKey): Promise<void> {
  return setDoc(doc(db, paths.userPrivate(uid, 'tour')), { doneOn: today });
}
