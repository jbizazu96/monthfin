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
 * "Start with Coach" in Meet Coach: remember that this person agreed (users/{uid}.coachConsentAt).
 * askCoach checks it on the server, so the returned promise lets the first question wait until
 * it is saved. Screens don't wait for it otherwise.
 */
export function saveCoachConsent(uid: string): Promise<void> {
  return updateDoc(refs.user(uid).withConverter(null), {
    coachConsentAt: serverTimestamp(),
  }).catch((error: unknown) => {
    reportWriteError('saveCoachConsent')(error);
    throw error;
  });
}

/**
 * The long first welcome was shown (users/{uid}.coachWelcomedAt): from now on Coach greets with
 * a short welcome back. Not awaited.
 */
export function markCoachWelcomed(uid: string): void {
  updateDoc(refs.user(uid).withConverter(null), {
    coachWelcomedAt: serverTimestamp(),
  }).catch(reportWriteError('markCoachWelcomed'));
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
 * "Stop using Coach" (Past chats): take back the agreement from Meet Coach (and coachNotes, a
 * switch older versions had), and delete every chat and message. askCoach refuses questions until the person
 * agrees again. The question counters stay (they hold no words); they go with the account.
 * Not awaited by screens.
 */
export function stopUsingCoach(uid: string): void {
  updateDoc(refs.user(uid).withConverter(null), {
    coachConsentAt: deleteField(),
    coachNotes: deleteField(),
    // Agreeing again starts with the long welcome again.
    coachWelcomedAt: deleteField(),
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
