// MonthFin Cloud Functions. The security rules stop anyone from adding themselves to a household
// or deleting one, so these run on the server with admin access and check everything
// themselves. They never log money amounts, and push messages never contain them.

import { randomInt } from 'node:crypto';

import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { setGlobalOptions } from 'firebase-functions/v2';
import { logger } from 'firebase-functions';

import {
  asPartnerPrefs,
  cleanName,
  INVITE_HOURS,
  joinProblem,
  JOIN_MESSAGES,
  leavePlan,
  makeCode,
  normalizeCode,
  partnerMessage,
  shouldTellPartner,
  type HouseholdDoc,
  type InviteDoc,
} from './logic';

initializeApp();
setGlobalOptions({ region: 'us-central1', maxInstances: 5 });
const db = getFirestore();

function signedInUid(auth: { uid: string } | undefined): string {
  if (!auth) throw new HttpsError('unauthenticated', 'Please sign in first.');
  return auth.uid;
}

function asHousehold(data: FirebaseFirestore.DocumentData | undefined): HouseholdDoc | null {
  if (!data || !Array.isArray(data.memberIds)) return null;
  return {
    ownerId: String(data.ownerId ?? ''),
    memberIds: data.memberIds.map(String),
    members: (data.members ?? {}) as HouseholdDoc['members'],
  };
}

function asInvite(data: FirebaseFirestore.DocumentData | undefined): InviteDoc | null {
  if (!data || typeof data.householdId !== 'string') return null;
  const expiresAt = data.expiresAt instanceof Timestamp ? data.expiresAt.toMillis() : 0;
  return { householdId: data.householdId, createdBy: String(data.createdBy ?? ''), expiresAtMs: expiresAt };
}

/**
 * A code for a partner to join your household. Returns the household's current code if it still
 * has more than a day left, so everyone in the household sees the same one; else a new one.
 */
export const createInvite = onCall(async (request) => {
  const uid = signedInUid(request.auth);
  const user = await db.doc(`users/${uid}`).get();
  const hid = user.get('householdId');
  if (typeof hid !== 'string') throw new HttpsError('failed-precondition', 'Set up your household first.');
  const household = asHousehold((await db.doc(`households/${hid}`).get()).data());
  if (!household?.memberIds.includes(uid)) {
    throw new HttpsError('permission-denied', 'You are not in this household.');
  }

  const now = Date.now();
  const existing = await db.collection(`households/${hid}/invites`).get();
  const usable = existing.docs
    .map((d) => ({ code: d.id, invite: asInvite(d.data()) }))
    .filter((x) => x.invite && x.invite.expiresAtMs - now > 24 * 3600 * 1000)
    .sort((a, b) => (b.invite?.expiresAtMs ?? 0) - (a.invite?.expiresAtMs ?? 0))[0];
  if (usable?.invite) return { code: usable.code, expiresAt: usable.invite.expiresAtMs };

  const expiresAt = Timestamp.fromMillis(now + INVITE_HOURS * 3600 * 1000);
  // A code is used once in the whole app; on the rare clash, pick another.
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = makeCode((max) => randomInt(max));
    try {
      const batch = db.batch();
      batch.create(db.doc(`invites/${code}`), { householdId: hid, createdBy: uid, expiresAt });
      // A copy under the household, so its members' codes can be found and cleaned up.
      batch.set(db.doc(`households/${hid}/invites/${code}`), {
        householdId: hid,
        createdBy: uid,
        expiresAt,
      });
      await batch.commit();
      // Old codes of this household stop working once a new one exists.
      const cleanup = db.batch();
      for (const old of existing.docs) {
        cleanup.delete(old.ref);
        cleanup.delete(db.doc(`invites/${old.id}`));
      }
      await cleanup.commit();
      return { code, expiresAt: expiresAt.toMillis() };
    } catch (error) {
      if ((error as { code?: number }).code !== 6) throw error; // 6 = ALREADY_EXISTS
    }
  }
  throw new HttpsError('unavailable', 'Could not make a code. Please try again.');
});

/** Join a household with an invite code. The person's profile then points at it. */
export const joinHousehold = onCall(async (request) => {
  const uid = signedInUid(request.auth);
  const code = normalizeCode(request.data?.code);
  const name = cleanName(request.data?.name);
  if (!code) throw new HttpsError('invalid-argument', 'Enter the 6-character code from the invite.');
  if (!name) throw new HttpsError('invalid-argument', 'Add your first name.');
  const email = typeof request.auth?.token.email === 'string' ? request.auth.token.email : '';

  const householdId = await db.runTransaction(async (tx) => {
    const inviteRef = db.doc(`invites/${code}`);
    const invite = asInvite((await tx.get(inviteRef)).data());
    const householdRef = invite ? db.doc(`households/${invite.householdId}`) : null;
    const household = householdRef ? asHousehold((await tx.get(householdRef)).data()) : null;
    const userRef = db.doc(`users/${uid}`);
    const user = await tx.get(userRef);
    const currentHouseholdId = user.get('householdId');
    let currentActive = false;
    if (typeof currentHouseholdId === 'string') {
      const current = asHousehold((await tx.get(db.doc(`households/${currentHouseholdId}`))).data());
      currentActive = !!current?.memberIds.includes(uid);
    }

    const problem = joinProblem({
      uid,
      nowMs: Date.now(),
      invite,
      household,
      currentHouseholdId: typeof currentHouseholdId === 'string' ? currentHouseholdId : null,
      currentHouseholdActive: currentActive,
    });
    if (problem === 'already-member' && invite) return invite.householdId;
    if (problem || !invite || !householdRef) {
      throw new HttpsError('failed-precondition', JOIN_MESSAGES[problem ?? 'not-found']);
    }

    tx.update(householdRef, {
      memberIds: FieldValue.arrayUnion(uid),
      [`members.${uid}`]: { name, role: 'member' },
    });
    // Joining skips onboarding: the household is already set up.
    tx.set(
      userRef,
      {
        name,
        email: user.get('email') ?? email,
        householdId: invite.householdId,
        onboardedAt: FieldValue.serverTimestamp(),
        ...(user.exists ? {} : { lastName: '', createdAt: FieldValue.serverTimestamp() }),
      },
      { merge: true },
    );
    return invite.householdId;
  });
  return { householdId };
});

/**
 * Delete the signed-in person's account. If they were the only member, the household and all
 * of its data go too. Otherwise they leave it (the next member becomes the owner if needed);
 * entries they logged stay with the household.
 */
export const deleteAccount = onCall(async (request) => {
  const uid = signedInUid(request.auth);
  const userRef = db.doc(`users/${uid}`);
  const hid = (await userRef.get()).get('householdId');

  if (typeof hid === 'string') {
    const householdRef = db.doc(`households/${hid}`);
    const household = asHousehold((await householdRef.get()).data());
    if (household?.memberIds.includes(uid)) {
      const plan = leavePlan(household, uid);
      if (plan.deleteHousehold) {
        const codes = await db.collection(`households/${hid}/invites`).get();
        await Promise.all(codes.docs.map((d) => db.doc(`invites/${d.id}`).delete()));
        await db.recursiveDelete(householdRef);
      } else {
        await householdRef.update({
          memberIds: plan.memberIds,
          ownerId: plan.ownerId,
          [`members.${uid}`]: FieldValue.delete(),
          ...(plan.ownerId !== household.ownerId
            ? { [`members.${plan.ownerId}.role`]: 'owner' }
            : {}),
        });
      }
    }
  }

  await db.recursiveDelete(userRef);
  await getAuth().deleteUser(uid);
  return { deleted: true };
});

/**
 * Partner activity: when someone logs a big expense, tell the other members who turned it on
 * (Profile -> Reminders). Each phone's token is in users/{uid}/pushTokens/{token}; tokens
 * that no longer work are deleted.
 */
export const notifyPartner = onDocumentCreated('households/{hid}/entries/{entryId}', async (event) => {
  const entry = event.data?.data();
  if (!entry || entry.type !== 'expense') return;
  const household = asHousehold((await db.doc(`households/${event.params.hid}`).get()).data());
  if (!household) return;
  const loggedBy = String(entry.memberId ?? '');
  const message = partnerMessage(household.members[loggedBy]?.name ?? '');
  const now = Date.now();

  // Logs say why each member was or wasn't told; never amounts, names or categories.
  const others = household.memberIds.filter((uid) => uid !== loggedBy);
  if (others.length === 0) {
    logger.info('notifyPartner: no other members in this household', { hid: event.params.hid });
    return;
  }
  for (const uid of others) {
    const prefs = asPartnerPrefs((await db.doc(`users/${uid}/private/reminders`).get()).data());
    if (!shouldTellPartner(entry as Parameters<typeof shouldTellPartner>[0], uid, prefs, now)) {
      logger.info('notifyPartner: skipped', {
        uid,
        reason: !prefs?.partner
          ? 'partner activity is off'
          : 'below their amount, or quiet hours',
      });
      continue;
    }
    const tokens = (await db.collection(`users/${uid}/pushTokens`).get()).docs.map((d) => d.id);
    if (tokens.length === 0) {
      logger.info('notifyPartner: skipped', { uid, reason: 'no phone registered for push' });
      continue;
    }
    const result = await getMessaging().sendEachForMulticast({
      tokens,
      notification: message,
      // Tapping it opens All entries, newest first, so the new expense is at the top.
      data: { url: '/entries' },
      android: { notification: { channelId: 'reminders' } },
    });
    const stale = result.responses
      .map((response, i) => ({ response, token: tokens[i] }))
      .filter(({ response }) =>
        ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'].includes(
          response.error?.code ?? '',
        ),
      );
    logger.info('notifyPartner: sent', {
      uid,
      phones: tokens.length,
      delivered: result.successCount,
      failed: result.failureCount,
    });
    await Promise.all(
      stale.map(({ token }) => db.doc(`users/${uid}/pushTokens/${token}`).delete()),
    );
  }
});
