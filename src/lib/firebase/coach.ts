import { getDocs, serverTimestamp, updateDoc, writeBatch } from '@react-native-firebase/firestore';

import { db } from './app';
import { reportWriteError } from './errors';
import { refs } from './paths';

/**
 * "Try Coach" in Meet Coach: remember that this person agreed (users/{uid}.coachConsentAt).
 * askCoach checks it on the server, so the returned promise lets the first question wait until
 * it is saved. Screens don't wait for it otherwise.
 */
export function saveCoachConsent(uid: string): Promise<void> {
  return updateDoc(refs.user(uid).withConverter(null), { coachConsentAt: serverTimestamp() }).catch(
    (error: unknown) => {
      reportWriteError('saveCoachConsent')(error);
      throw error;
    },
  );
}

/** Delete one Coach chat and its messages (Past chats, swipe left). Not awaited by screens. */
export function deleteCoachThread(uid: string, threadId: string): void {
  getDocs(refs.coachMessages(uid, threadId))
    .then((messages) => {
      const batch = writeBatch(db);
      for (const message of messages.docs) batch.delete(message.ref);
      batch.delete(refs.coachThread(uid, threadId));
      return batch.commit();
    })
    .catch(reportWriteError('deleteCoachThread'));
}

/** "Let Coach see notes" on or off (users/{uid}.coachNotes). Not awaited: works offline. */
export function setCoachNotes(uid: string, on: boolean): void {
  updateDoc(refs.user(uid).withConverter(null), { coachNotes: on }).catch(
    reportWriteError('setCoachNotes'),
  );
}
