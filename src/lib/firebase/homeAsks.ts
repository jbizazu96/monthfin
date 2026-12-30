import { doc, setDoc } from '@react-native-firebase/firestore';

import type { DateKey } from '@/types';

import { db } from './app';
import { paths } from './paths';

/**
 * This person answered one of Home's popups ("December is almost done", "Is Rent a monthly
 * bill?"): it never pops up again, on any of their phones. Until it's dealt with, its card stays
 * on Home. Not awaited by screens.
 */
export function markHomeAsked(uid: string, key: string, today: DateKey): Promise<void> {
  return setDoc(
    doc(db, paths.userPrivate(uid, 'homeAsks')),
    { asked: { [key]: today } },
    { merge: true },
  );
}
