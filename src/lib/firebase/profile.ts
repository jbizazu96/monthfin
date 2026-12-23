import {
  deleteField,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from '@react-native-firebase/firestore';

import type { DeviceInfo, Language } from '@/types';

import { db } from './app';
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
 * Firestore saves it locally at once and syncs when online; sign-up awaits it before logging out.
 */
export function saveNewProfile(uid: string, profile: NewProfile): Promise<void> {
  return setDoc(refs.user(uid).withConverter(null), {
    name: profile.firstName,
    lastName: profile.lastName,
    email: profile.email,
    householdId: null,
    onboardedAt: null,
    createdAt: serverTimestamp(),
  }).catch(reportWriteError('saveNewProfile'));
}

/**
 * Your account: change your first and last name. The household's member list shows the first
 * name too, so both change together. Not awaited: it saves offline and syncs later.
 */
export function updateMyName(uid: string, hid: string, firstName: string, lastName: string): void {
  const batch = writeBatch(db);
  batch.update(refs.user(uid).withConverter(null), { name: firstName, lastName });
  batch.update(refs.household(hid).withConverter(null), { [`members.${uid}.name`]: firstName });
  batch.commit().catch(reportWriteError('updateMyName'));
}

/**
 * Your account → Language: English or French, or null to follow the phone again (the field is
 * removed). Not awaited: it saves offline, and the app switches language right away.
 */
export function updateMyLanguage(uid: string, language: Language | null): void {
  updateDoc(refs.user(uid).withConverter(null), {
    language: language ?? deleteField(),
  }).catch(reportWriteError('updateMyLanguage'));
}

/** The phone's language on the profile, so emails and pushes sent later are in it. */
export function updatePhoneLanguage(uid: string, language: Language): void {
  updateDoc(refs.user(uid).withConverter(null), { phoneLanguage: language }).catch(
    reportWriteError('updatePhoneLanguage'),
  );
}

/** The app version and phone model, for support (DeviceSync writes it when it changes). */
export function updateDevice(uid: string, device: DeviceInfo): void {
  updateDoc(refs.user(uid).withConverter(null), { device }).catch(reportWriteError('updateDevice'));
}
