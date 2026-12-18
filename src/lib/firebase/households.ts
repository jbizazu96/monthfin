import {
  deleteField,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from '@react-native-firebase/firestore';

import type { HouseholdAudience } from '@/types';

import { db } from './app';
import { refs } from './paths';

export interface CreateHouseholdInput {
  uid: string;
  email: string;
  name: string;
  householdName: string;
  audience: HouseholdAudience;
  /** True when users/{uid} was already saved at sign-up. */
  hasProfile: boolean;
}

/**
 * Create the household and the user's profile in one batch.
 * The security rules only allow a household whose only member and owner is the signed-in user,
 * and a profile that points at a household the user is a member of.
 * Not awaited by callers: Firestore applies it locally right away and syncs when online.
 */
export function createHousehold(input: CreateHouseholdInput): {
  householdId: string;
  done: Promise<void>;
} {
  const householdRef = refs.newHousehold();
  const batch = writeBatch(db);
  // Raw data (not the converter) so serverTimestamp() is allowed.
  batch.set(householdRef.withConverter(null), {
    name: input.householdName.trim(),
    ownerId: input.uid,
    memberIds: [input.uid],
    members: { [input.uid]: { name: input.name.trim(), role: 'owner' } },
    audience: input.audience,
    currency: 'USD',
    createdAt: serverTimestamp(),
  });
  // Merge, so the last name and createdAt saved at sign-up are kept. A profile that does not
  // exist yet (Apple or Google without a name) gets its createdAt here.
  batch.set(
    refs.user(input.uid).withConverter(null),
    {
      name: input.name.trim(),
      email: input.email,
      householdId: householdRef.id,
      onboardedAt: null,
      // A new budget of their own: an old "you were removed" note no longer applies.
      removedFrom: deleteField(),
      ...(input.hasProfile ? {} : { lastName: '', createdAt: serverTimestamp() }),
    },
    { merge: true },
  );
  return { householdId: householdRef.id, done: batch.commit() };
}

/** The owner switches the household's plan (Just me, Couple, Family). Works offline. */
export function updateHouseholdPlan(hid: string, audience: HouseholdAudience): Promise<void> {
  return updateDoc(refs.household(hid).withConverter(null), { audience });
}

/** The person read "You're no longer in ..." and chose what to do next: the note goes. */
export function clearRemovedNote(uid: string): Promise<void> {
  return updateDoc(refs.user(uid).withConverter(null), { removedFrom: deleteField() });
}

/** Mark onboarding finished for this person. */
export function markOnboarded(uid: string): Promise<void> {
  return updateDoc(refs.user(uid).withConverter(null), { onboardedAt: serverTimestamp() });
}

/** Change the pick on "Who is this budget for?" after the household exists. */
export function updateHousehold(
  hid: string,
  changes: { name: string; audience: HouseholdAudience },
): Promise<void> {
  return updateDoc(refs.household(hid).withConverter(null), {
    name: changes.name.trim(),
    audience: changes.audience,
  });
}

/** Partner and children names from "Who's in your household?". */
export function updateHouseholdPeople(
  hid: string,
  people: { partnerName: string; children: string[] },
): Promise<void> {
  return updateDoc(refs.household(hid).withConverter(null), {
    partnerName: people.partnerName.trim().slice(0, 40),
    children: people.children
      .map((child) => child.trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, 12),
  });
}
