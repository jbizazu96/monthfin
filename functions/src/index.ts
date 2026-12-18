// MonthFin Cloud Functions. The security rules stop anyone from adding themselves to a household
// or deleting one, so these run on the server with admin access and check everything
// themselves. They never log money amounts, and push messages never contain them.

import { randomInt } from 'node:crypto';

import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';

import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { setGlobalOptions } from 'firebase-functions/v2';
import { logger } from 'firebase-functions';
import { defineSecret } from 'firebase-functions/params';

import {
  asCoachState,
  askCoachInput,
  chatCutoffMs,
  checkChart,
  claudeMessages,
  coachReply,
  coachDayKey,
  COACH_LIMITS,
  COACH_HISTORY_MESSAGES,
  COACH_MAX_TOKENS,
  COACH_MODEL,
  COACH_SYSTEM_PROMPT,
  questionsLeft,
  refundQuestion,
  reserveQuestion,
  summaryBlock,
  threadTitle,
  type CoachChart,
  type StoredMessage,
} from './coach';

import {
  actionLink,
  cleanEmail,
  isPayday,
  localDateKey,
  LOGO_CID,
  nextSendTimes,
  PAYDAY_EMAIL_HOUR,
  paydayEmail,
  REPLY_TO,
  resetEmail,
  SENDERS,
  verifyEmail,
  type Email,
} from './email';
import { LOGO_PNG_BASE64 } from './logo';
import {
  addWrongTry,
  asJoinAttempts,
  asPartnerPrefs,
  cleanName,
  countsAsWrong,
  INVITE_HOURS,
  INVITE_MESSAGES,
  inviteProblem,
  joinLocked,
  joinProblem,
  JOIN_MESSAGES,
  type JoinProblem,
  leavePlan,
  localHour,
  makeCode,
  normalizeCode,
  partnerMessage,
  REMOVE_MESSAGES,
  removedNote,
  removeProblem,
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
    name: typeof data.name === 'string' ? data.name : undefined,
    ownerId: String(data.ownerId ?? ''),
    memberIds: data.memberIds.map(String),
    members: (data.members ?? {}) as HouseholdDoc['members'],
    audience: typeof data.audience === 'string' ? data.audience : undefined,
  };
}

function asInvite(data: FirebaseFirestore.DocumentData | undefined): InviteDoc | null {
  if (!data || typeof data.householdId !== 'string') return null;
  const expiresAt = data.expiresAt instanceof Timestamp ? data.expiresAt.toMillis() : 0;
  return {
    householdId: data.householdId,
    createdBy: String(data.createdBy ?? ''),
    expiresAtMs: expiresAt,
  };
}

/**
 * A code for a partner to join your household. Only the owner gets one, and only while the
 * household has room (a couple holds 2). Returns the current code if it still has more than a
 * day left; else a new one. Errors carry `details.reason`: 'not-owner' or 'full'.
 */
export const createInvite = onCall(async (request) => {
  const uid = signedInUid(request.auth);
  const user = await db.doc(`users/${uid}`).get();
  const hid = user.get('householdId');
  if (typeof hid !== 'string')
    throw new HttpsError('failed-precondition', 'Set up your household first.');
  const household = asHousehold((await db.doc(`households/${hid}`).get()).data());
  if (!household?.memberIds.includes(uid)) {
    throw new HttpsError('permission-denied', 'You are not in this household.');
  }
  const problem = inviteProblem(household, uid);
  const existing = await db.collection(`households/${hid}/invites`).get();
  if (problem) {
    // A household that's full has no use for an old code: it stops working.
    if (problem === 'full')
      await deleteCodes(
        existing.docs.map((d) => d.id),
        hid,
      );
    throw new HttpsError('failed-precondition', INVITE_MESSAGES[problem], { reason: problem });
  }

  const now = Date.now();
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

/** Delete invite codes (both copies). */
async function deleteCodes(codes: string[], hid: string): Promise<void> {
  if (!codes.length) return;
  const batch = db.batch();
  for (const code of codes) {
    batch.delete(db.doc(`invites/${code}`));
    batch.delete(db.doc(`households/${hid}/invites/${code}`));
  }
  await batch.commit();
}

/**
 * The owner removes someone from the household. That person stops seeing it; their profile gets
 * a `removedFrom` note, so their app explains what happened and offers to start their own budget
 * or join with a new code. Entries they logged stay with the household. Nobody can remove the
 * owner.
 */
export const removeMember = onCall(async (request) => {
  const uid = signedInUid(request.auth);
  const memberId = request.data?.memberId;
  if (typeof memberId !== 'string' || !memberId || memberId.includes('/')) {
    throw new HttpsError('invalid-argument', 'Choose who to remove.');
  }
  const hid = (await db.doc(`users/${uid}`).get()).get('householdId');
  if (typeof hid !== 'string')
    throw new HttpsError('failed-precondition', 'Set up your household first.');

  const householdRef = db.doc(`households/${hid}`);
  const problem = await db.runTransaction(async (tx) => {
    const household = asHousehold((await tx.get(householdRef)).data());
    if (!household?.memberIds.includes(uid)) return 'not-owner' as const;
    const memberRef = db.doc(`users/${memberId}`);
    const member = await tx.get(memberRef);
    const why = removeProblem(household, uid, memberId);
    if (why) return why;
    tx.update(householdRef, {
      memberIds: FieldValue.arrayRemove(memberId),
      [`members.${memberId}`]: FieldValue.delete(),
    });
    // Only if it still points here (they may have moved on already).
    if (member.exists && member.get('householdId') === hid) {
      tx.update(memberRef, {
        householdId: FieldValue.delete(),
        onboardedAt: FieldValue.delete(),
        removedFrom: { ...removedNote(household), at: FieldValue.serverTimestamp() },
      });
    }
    return null;
  });
  if (problem) throw new HttpsError('failed-precondition', REMOVE_MESSAGES[problem]);
  return { removed: true };
});

/**
 * Join a household with an invite code. The person's profile then points at it. A code works
 * once: it is deleted as soon as someone joins with it. Three wrong codes pause joining for an
 * hour for that account (counted in the same transaction, so tries at once can't slip past).
 */
export const joinHousehold = onCall(async (request) => {
  const uid = signedInUid(request.auth);
  const code = normalizeCode(request.data?.code);
  const name = cleanName(request.data?.name);
  if (!code)
    throw new HttpsError('invalid-argument', 'Enter the 6-character code from the invite.');
  if (!name) throw new HttpsError('invalid-argument', 'Add your first name.');
  const email = typeof request.auth?.token.email === 'string' ? request.auth.token.email : '';

  const attemptsRef = db.doc(`joinAttempts/${uid}`);
  type JoinOutcome = { householdId: string } | { problem: JoinProblem };
  const outcome = await db.runTransaction(async (tx): Promise<JoinOutcome> => {
    const now = Date.now();
    const attempts = asJoinAttempts((await tx.get(attemptsRef)).data());
    if (joinLocked(attempts, now)) return { problem: 'too-many-tries' };
    const inviteRef = db.doc(`invites/${code}`);
    const invite = asInvite((await tx.get(inviteRef)).data());
    const householdRef = invite ? db.doc(`households/${invite.householdId}`) : null;
    const household = householdRef ? asHousehold((await tx.get(householdRef)).data()) : null;
    const userRef = db.doc(`users/${uid}`);
    const user = await tx.get(userRef);
    const currentHouseholdId = user.get('householdId');
    let currentActive = false;
    if (typeof currentHouseholdId === 'string') {
      const current = asHousehold(
        (await tx.get(db.doc(`households/${currentHouseholdId}`))).data(),
      );
      currentActive = !!current?.memberIds.includes(uid);
    }

    const problem = joinProblem({
      uid,
      nowMs: now,
      invite,
      household,
      currentHouseholdId: typeof currentHouseholdId === 'string' ? currentHouseholdId : null,
      currentHouseholdActive: currentActive,
    });
    if (problem === 'already-member' && invite) return { householdId: invite.householdId };
    if (problem || !invite || !householdRef) {
      // Saved with this transaction; the error is thrown once it has committed.
      if (countsAsWrong(problem ?? 'not-found')) tx.set(attemptsRef, addWrongTry(attempts, now));
      return { problem: problem ?? 'not-found' };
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
        // In a household again: a note about an earlier removal no longer applies.
        removedFrom: FieldValue.delete(),
        ...(user.exists ? {} : { lastName: '', createdAt: FieldValue.serverTimestamp() }),
      },
      { merge: true },
    );
    // Used once: the code stops working now, and the wrong tries start over.
    tx.delete(inviteRef);
    tx.delete(db.doc(`households/${invite.householdId}/invites/${code}`));
    tx.delete(attemptsRef);
    return { householdId: invite.householdId };
  });
  if ('problem' in outcome) {
    throw new HttpsError('failed-precondition', JOIN_MESSAGES[outcome.problem]);
  }
  return { householdId: outcome.householdId };
});

/**
 * Delete the signed-in person's account. If they were the only member, the household and all
 * of its data go too. Otherwise they leave it (the next member becomes the owner if needed);
 * entries they logged stay with the household. Their Coach chats and counters are deleted.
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

  // Coach chats and counters are the person's own: they go with the account.
  await db.recursiveDelete(db.doc(`coach/${uid}`));
  await db.doc(`joinAttempts/${uid}`).delete();
  await db.doc(`emailLog/${uid}`).delete();
  await db.recursiveDelete(userRef);
  await getAuth().deleteUser(uid);
  return { deleted: true };
});

/**
 * Partner activity: when someone logs a big expense, tell the other members who turned it on
 * (Profile -> Reminders). Each phone's token is in users/{uid}/pushTokens/{token}; tokens
 * that no longer work are deleted.
 */
export const notifyPartner = onDocumentCreated(
  'households/{hid}/entries/{entryId}',
  async (event) => {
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
          [
            'messaging/registration-token-not-registered',
            'messaging/invalid-registration-token',
          ].includes(response.error?.code ?? ''),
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
  },
);

/** The Claude API key, kept in Secret Manager (never in the app or in git). */
const anthropicKey = defineSecret('ANTHROPIC_API_KEY');

const COACH_UNAVAILABLE = "Coach couldn't answer just now. Try again in a moment.";

/**
 * Coach: answer a question about the household's money. The app sends the month summary
 * (totals only, from buildCoachSummary) and the question; earlier messages of the chat are
 * read here. Only people who agreed in Meet Coach can ask. A question Coach can't answer is
 * not counted. Logs keep token counts only: never questions, answers or summaries.
 */
export const askCoach = onCall(
  { secrets: [anthropicKey], timeoutSeconds: 60, memory: '256MiB' },
  async (request) => {
    const uid = signedInUid(request.auth);
    const parsed = askCoachInput.safeParse(request.data);
    if (!parsed.success) {
      throw new HttpsError('invalid-argument', 'Questions can be up to 500 characters.');
    }
    const input = parsed.data;

    const user = await db.doc(`users/${uid}`).get();
    if (!user.get('coachConsentAt')) {
      throw new HttpsError('failed-precondition', 'Meet Coach first.');
    }

    const coachRef = db.doc(`coach/${uid}`);
    const threads = coachRef.collection('threads');
    const threadRef = input.threadId ? threads.doc(input.threadId) : threads.doc();
    if (input.threadId && !(await threadRef.get()).exists) {
      throw new HttpsError('not-found', 'That chat was deleted.');
    }
    const dayKey = coachDayKey(Date.now(), input.timeZone);

    // Count the question first, so two at once can't both slip past a limit.
    const reserved = await db.runTransaction(async (tx) => {
      const state = asCoachState((await tx.get(coachRef)).data());
      const result = reserveQuestion(state, dayKey, COACH_LIMITS);
      if (result.ok) tx.set(coachRef, result.state);
      return result;
    });
    if (!reserved.ok) {
      throw new HttpsError(
        'resource-exhausted',
        reserved.stop === 'paywall'
          ? "You've used your free questions."
          : "That's all the questions for today. Coach is back tomorrow.",
        { reason: reserved.stop },
      );
    }
    const refund = () =>
      db.runTransaction(async (tx) => {
        const state = asCoachState((await tx.get(coachRef)).data());
        tx.set(coachRef, refundQuestion(state, dayKey));
      });

    const recent = input.threadId
      ? await threadRef
          .collection('messages')
          .orderBy('createdAt', 'desc')
          .limit(COACH_HISTORY_MESSAGES)
          .get()
      : null;
    const history: StoredMessage[] = (recent?.docs ?? [])
      .map(
        (d) =>
          ({
            role: d.get('role') === 'coach' ? 'coach' : 'user',
            text: String(d.get('text') ?? ''),
          }) as StoredMessage,
      )
      .reverse();

    let answer = '';
    let chart: CoachChart | null = null;
    try {
      const client = new Anthropic({
        apiKey: anthropicKey.value(),
        maxRetries: 2,
        timeout: 45_000,
      });
      // Structured output: the reply is JSON with the answer and an optional chart.
      const response = await client.messages.parse({
        model: COACH_MODEL,
        max_tokens: COACH_MAX_TOKENS,
        thinking: { type: 'disabled' },
        output_config: { effort: 'low', format: zodOutputFormat(coachReply) },
        system: [
          // Same for everyone: cached. The summary changes, so it comes after.
          { type: 'text', text: COACH_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } },
          { type: 'text', text: summaryBlock(input.summary) },
        ],
        messages: claudeMessages(history, input.question),
      });
      logger.info('askCoach: answered', {
        stop: response.stop_reason,
        inputTokens: response.usage.input_tokens,
        cachedTokens: response.usage.cache_read_input_tokens ?? 0,
        cacheWriteTokens: response.usage.cache_creation_input_tokens ?? 0,
        outputTokens: response.usage.output_tokens,
      });
      const reply = response.stop_reason === 'end_turn' ? response.parsed_output : null;
      if (reply) {
        answer = reply.answer.trim();
        chart = checkChart(reply.chart, input.summary);
        if (reply.chart && !chart) logger.info('askCoach: chart dropped');
      }
    } catch (error) {
      logger.warn('askCoach: Claude API error', {
        status: error instanceof Anthropic.APIError ? error.status : undefined,
        type: error instanceof Error ? error.name : typeof error,
      });
    }
    // A decline, a cut-off answer, an empty one or an error: tell them, and don't count it.
    if (!answer) {
      await refund();
      throw new HttpsError('unavailable', COACH_UNAVAILABLE);
    }

    const now = Date.now();
    const batch = db.batch();
    if (input.threadId) {
      batch.update(threadRef, {
        updatedAt: Timestamp.fromMillis(now),
        messageCount: FieldValue.increment(2),
      });
    } else {
      batch.set(threadRef, {
        title: threadTitle(input.question),
        month: dayKey.slice(0, 7),
        createdAt: Timestamp.fromMillis(now),
        updatedAt: Timestamp.fromMillis(now),
        messageCount: 2,
      });
    }
    const messages = threadRef.collection('messages');
    batch.set(messages.doc(), {
      role: 'user',
      text: input.question,
      createdAt: Timestamp.fromMillis(now),
    });
    batch.set(messages.doc(), {
      role: 'coach',
      text: answer,
      ...(chart ? { chart } : {}),
      createdAt: Timestamp.fromMillis(now + 1),
    });
    try {
      await batch.commit();
    } catch {
      // The chat was deleted while Coach was answering: don't count the question.
      await refund();
      throw new HttpsError('not-found', 'That chat was deleted.');
    }

    return {
      threadId: threadRef.id,
      answer,
      chart,
      left: questionsLeft(reserved.state, dayKey),
    };
  },
);

/**
 * Every night, delete Coach chats nobody has asked in for COACH_CHAT_DAYS (30) days (updatedAt,
 * which every question moves), with their messages, for everyone. Logs only how many, never
 * what was in them.
 */
export const cleanCoachChats = onSchedule(
  { schedule: 'every day 03:00', timeZone: 'America/New_York' },
  async () => {
    const cutoff = Timestamp.fromMillis(chatCutoffMs(Date.now()));
    let deleted = 0;
    // In pages, so a big night never loads everything at once.
    for (;;) {
      const old = await db
        .collectionGroup('threads')
        .where('updatedAt', '<', cutoff)
        .limit(200)
        .get();
      if (old.empty) break;
      let page = 0;
      for (const thread of old.docs) {
        // Only Coach chats live in a "threads" collection (coach/{uid}/threads).
        if (thread.ref.parent.parent?.parent.id !== 'coach') continue;
        await db.recursiveDelete(thread.ref);
        page += 1;
      }
      deleted += page;
      // A short page is the last one; a page with nothing to delete would only repeat.
      if (old.size < 200 || page === 0) break;
    }
    logger.info('cleanCoachChats', { deleted });
  },
);

// ---------- Emails (Resend) ----------
// Sent with Resend's REST API (https://resend.com/docs/api-reference/emails/send-email), using
// fetch: no extra package. The key is the RESEND_API_KEY secret. Logs never hold addresses or
// email text, only which kind went out.

const resendKey = defineSecret('RESEND_API_KEY');

async function sendEmail(from: string, to: string, email: Email, kind: string): Promise<void> {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${resendKey.value()}`,
      'content-type': 'application/json',
      'user-agent': 'monthfin-functions',
    },
    body: JSON.stringify({
      from,
      to: [to],
      reply_to: REPLY_TO,
      subject: email.subject,
      html: email.html,
      text: email.text,
      tags: [{ name: 'kind', value: kind }],
      attachments: [
        {
          content: LOGO_PNG_BASE64,
          filename: 'monthfin-logo.png',
          content_type: 'image/png',
          content_id: LOGO_CID,
        },
      ],
    }),
  });
  if (!response.ok) {
    logger.error('email failed', { kind, status: response.status });
    throw new Error(`Resend answered ${response.status}`);
  }
  logger.info('email sent', { kind });
}

/**
 * Count a verification or reset email in emailLog/{uid} (at most 3 an hour). Returns false
 * when this one would be too many. Written only by these functions; no app access.
 */
async function allowEmail(uid: string, field: 'verifySent' | 'resetSent'): Promise<boolean> {
  const ref = db.doc(`emailLog/${uid}`);
  return db.runTransaction(async (tx) => {
    const times = nextSendTimes((await tx.get(ref)).get(field), Date.now());
    if (!times) return false;
    tx.set(ref, { [field]: times }, { merge: true });
    return true;
  });
}

/** The person's first name for a greeting (users/{uid}.name), or ''. */
async function firstName(uid: string): Promise<string> {
  const name = (await db.doc(`users/${uid}`).get()).get('name');
  return typeof name === 'string' ? name.slice(0, 60) : '';
}

/**
 * Right after signing up with email and password (and from Profile, "Send again"): a "Confirm
 * your email" email from verify@ with Firebase's verification link. Apple and Google accounts
 * are already verified.
 */
export const sendVerifyEmail = onCall({ secrets: [resendKey] }, async (request) => {
  const uid = signedInUid(request.auth);
  const user = await getAuth().getUser(uid);
  if (!user.email || user.emailVerified) return { sent: false };
  if (!(await allowEmail(uid, 'verifySent'))) {
    throw new HttpsError(
      'resource-exhausted',
      'We just sent one. Check your inbox, or try again in an hour.',
    );
  }
  const link = actionLink(await getAuth().generateEmailVerificationLink(user.email));
  const name = await firstName(uid);
  try {
    await sendEmail(
      SENDERS.verify,
      user.email,
      verifyEmail(name, link, new Date().getFullYear()),
      'verify',
    );
  } catch {
    throw new HttpsError('unavailable', 'We couldn’t send the email. Please try again.');
  }
  return { sent: true };
});

/**
 * "Forgot password?": a reset email from reset@ with Firebase's reset link. Anyone can call it
 * (they're signed out), so the answer is the same whether or not the email has an account, and
 * each account gets at most 3 an hour.
 */
export const sendPasswordReset = onCall({ secrets: [resendKey] }, async (request) => {
  const email = cleanEmail(request.data?.email);
  if (!email) throw new HttpsError('invalid-argument', 'Enter a valid email.');
  try {
    const user = await getAuth().getUserByEmail(email);
    // Only accounts that sign in with a password have one to reset.
    if (!user.providerData.some((p) => p.providerId === 'password')) return { ok: true };
    if (!(await allowEmail(user.uid, 'resetSent'))) return { ok: true };
    const link = actionLink(await getAuth().generatePasswordResetLink(email));
    const name = await firstName(user.uid);
    await sendEmail(
      SENDERS.reset,
      email,
      resetEmail(name, email, link, new Date().getFullYear()),
      'reset',
    );
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code !== 'auth/user-not-found') logger.error('sendPasswordReset failed', { code });
  }
  return { ok: true };
});

/**
 * Every hour: on a payday (a repeating income with reminders on), email each member of that
 * household at 9 AM their time, once that day, from info@. Only verified addresses, and only if
 * "Payday email" is on (Profile -> Reminders; on unless turned off). No amounts.
 */
export const paydayEmails = onSchedule(
  { schedule: 'every 1 hours', secrets: [resendKey] },
  async () => {
    const now = Date.now();
    const year = new Date(now).getFullYear();
    const items = await db.collectionGroup('recurring').where('remind', '==', true).get();
    // Household id -> its repeating incomes.
    const incomes = new Map<string, FirebaseFirestore.DocumentData[]>();
    for (const doc of items.docs) {
      const hid = doc.ref.parent.parent?.id;
      const data = doc.data();
      if (!hid || data.template?.type !== 'income') continue;
      incomes.set(hid, [...(incomes.get(hid) ?? []), data]);
    }
    let sent = 0;
    for (const [hid, list] of incomes) {
      const household = asHousehold((await db.doc(`households/${hid}`).get()).data());
      for (const uid of household?.memberIds ?? []) {
        const prefs = (await db.doc(`users/${uid}/private/reminders`).get()).data() ?? {};
        if (prefs.paydayEmail === false) continue;
        const timeZone = typeof prefs.timeZone === 'string' ? prefs.timeZone : '';
        if (localHour(now, timeZone) < PAYDAY_EMAIL_HOUR) continue;
        const today = localDateKey(now, timeZone);
        if (!list.some((item) => isPayday(item, today))) continue;
        const logRef = db.doc(`emailLog/${uid}`);
        if ((await logRef.get()).get('paydaySentOn') === today) continue;
        try {
          const user = await getAuth().getUser(uid);
          if (!user.email || !user.emailVerified) continue;
          // Marked first, so a retry of this run never sends twice.
          await logRef.set({ paydaySentOn: today }, { merge: true });
          await sendEmail(
            SENDERS.info,
            user.email,
            paydayEmail(await firstName(uid), year),
            'payday',
          );
          sent += 1;
        } catch (error) {
          logger.error('payday email failed', { code: (error as { code?: string }).code });
        }
      }
    }
    logger.info('paydayEmails', { sent });
  },
);
