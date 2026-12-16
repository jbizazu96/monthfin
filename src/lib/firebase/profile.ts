import { serverTimestamp, setDoc } from '@react-native-firebase/firestore';

import { refs } from './paths';
import { reportWriteError } from './errors';

export interface NewProfile {
  firstName: string;
  lastName: string;
  email: string;
}

/**
 * Create users/{uid} right after a new account is made, before there is a household
 * (householdId stays null until "Who is this budget for?").
 * Not awaited: Firestore saves it locally at once and syncs when online.
 */
export function saveNewProfile(uid: string, profile: NewProfile): void {
  setDoc(refs.user(uid).withConverter(null), {
    name: profile.firstName,
    lastName: profile.lastName,
    email: profile.email,
    householdId: null,
    onboardedAt: null,
    createdAt: serverTimestamp(),
  }).catch(reportWriteError('saveNewProfile'));
}
