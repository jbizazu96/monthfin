import {
  deleteField,
  type DocumentReference,
  getDocs,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from '@react-native-firebase/firestore';

import { db } from './app';
import { reportWriteError } from './errors';
import { refs } from './paths';

/**
 * "Start with Coach" in Meet Coach: remember that this person agreed (users/{uid}.coachConsentAt)
 * and their answer to "Let Coach see notes" (coachNotes), asked there before the first question.
 * askCoach checks it on the server, so the returned promise lets the first question wait until
 * it is saved. Screens don't wait for it otherwise.
 */
export function saveCoachConsent(uid: string, notes: boolean): Promise<void> {
  return updateDoc(refs.user(uid).withConverter(null), {
    coachConsentAt: serverTimestamp(),
    coachNotes: notes,
  }).catch((error: unknown) => {
    reportWriteError('saveCoachConsent')(error);
    throw error;
  });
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

/** Firestore takes at most 500 writes in one batch. */
const BATCH_LIMIT = 450;

/**
 * "Stop using Coach" (Past chats): take back the agreement from Meet Coach (and "Let Coach see
 * notes"), and delete every chat and message. askCoach refuses questions until the person
 * agrees again. The question counters stay (they hold no words); they go with the account.
 * Not awaited by screens.
 */
export function stopUsingCoach(uid: string): void {
  updateDoc(refs.user(uid).withConverter(null), {
    coachConsentAt: deleteField(),
    coachNotes: deleteField(),
  }).catch(reportWriteError('stopUsingCoach'));
  getDocs(refs.coachThreads(uid))
    .then(async (threads) => {
      const refsToDelete: DocumentReference[] = [];
      for (const thread of threads.docs) {
        const messages = await getDocs(refs.coachMessages(uid, thread.id));
        refsToDelete.push(
          ...messages.docs.map((m) => m.ref.withConverter(null)),
          thread.ref.withConverter(null),
        );
      }
      for (let i = 0; i < refsToDelete.length; i += BATCH_LIMIT) {
        const batch = writeBatch(db);
        for (const ref of refsToDelete.slice(i, i + BATCH_LIMIT)) batch.delete(ref);
        await batch.commit();
      }
    })
    .catch(reportWriteError('stopUsingCoach'));
}

/** "Let Coach see notes" on or off (users/{uid}.coachNotes). Not awaited: works offline. */
export function setCoachNotes(uid: string, on: boolean): void {
  updateDoc(refs.user(uid).withConverter(null), { coachNotes: on }).catch(
    reportWriteError('setCoachNotes'),
  );
}
