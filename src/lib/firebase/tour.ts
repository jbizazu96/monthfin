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

/**
 * The Home card "Invite <partner>" stays hidden until this day: a week after "Not now", two
 * days after sending an invite (the code works 48 hours). Not awaited by screens.
 */
export function hidePartnerInvite(uid: string, until: DateKey): Promise<void> {
  return setDoc(doc(db, paths.userPrivate(uid, 'invite')), { snoozedUntil: until });
}
