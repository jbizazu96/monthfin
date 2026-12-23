// MonthFin Cloud Functions. The security rules stop anyone from adding themselves to a household
// or deleting one, so these run on the server with admin access and check everything
// themselves. They never log money amounts, and push messages never contain them.

import { langOf, userLang, words, type Lang } from './words';
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';

import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { onDocumentCreated, onDocumentWritten } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';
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
  coachModel,
  coachThinking,
  looksGarbled,
  retryModel,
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
  accountDeletedEmail,
  actionLink,
  checkinEmail,
  checkinMonth,
  coupleEndedOwnerEmail,
  coupleEndedPartnerEmail,
  CHECKIN_EMAIL_HOUR,
  cleanEmail,
  freshPasswordChange,
  isUnsubscribeKind,
  MAX_WINS_EMAILS_PER_DAY,
  memberJoinedEmail,
  newWinIds,
  winsEmail,
  winWords,
  type WinWords,
  passwordChangedEmail,
  unsubscribeLinks,
  UNSUBSCRIBE_KINDS,
  type UnsubscribeKind,
  welcomeEmail,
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
  asCouple,
  asSubscription,
  coupleStep,
  graceEndsOn,
  hasPro,
  paysForCouple,
  PRO_LIVE,
  type HouseholdCouple,
} from './plans';
import {
  addWrongTry,
  asJoinAttempts,
  asPartnerPrefs,
  cleanName,
  countsAsWrong,
  INVITE_HOURS,
  inviteProblem,
  joinLocked,
  joinProblem,
  type JoinProblem,
  leavePlan,
  localHour,
  makeCode,
  normalizeCode,
  partnerMessage,
  removedNote,
  removeProblem,
  shouldTellPartner,
  type HouseholdDoc,
  type InviteDoc,
} from './logic';

initializeApp();
setGlobalOptions({ region: 'us-central1', maxInstances: 5 });
const db = getFirestore();
// Resend's key (emails). Defined up here because several functions below send emails.
const resendKey = defineSecret('RESEND_API_KEY');

/** Today's date, 'YYYY-MM-DD' in UTC: subscriptions count whole days. */
function utcToday(): string {
  return new Date().toISOString().slice(0, 10);
}

/** A person's own MonthFin Pro subscription (subscriptions/{uid}), or null. */
async function ownSubscription(uid: string) {
  return asSubscription((await db.doc(`subscriptions/${uid}`).get()).data());
}

/** The household's copy of its owner's Couple plan, or null. */
async function householdCouple(hid: unknown): Promise<HouseholdCouple | null> {
  if (typeof hid !== 'string') return null;
  return asCouple((await db.doc(`households/${hid}`).get()).get('couple'));
}

function signedInUid(auth: { uid: string } | undefined, lang: Lang = 'en'): string {
  if (!auth) throw new HttpsError('unauthenticated', words(lang).errors.signIn);
  return auth.uid;
}

/** The app's language, sent with every call (src/lib/firebase/functions.ts). */
function requestLang(request: { data?: unknown }): Lang {
  const data = request.data;
  return langOf(data && typeof data === 'object' ? (data as { lang?: unknown }).lang : undefined);
}

/** The language someone reads, for emails and pushes sent later (users/{uid}). */
async function langFor(uid: string): Promise<Lang> {
  return userLang((await db.doc(`users/${uid}`).get()).data());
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
  const lang = requestLang(request);
  const errors = words(lang).errors;
  const uid = signedInUid(request.auth, lang);
  const user = await db.doc(`users/${uid}`).get();
  const hid = user.get('householdId');
  if (typeof hid !== 'string') throw new HttpsError('failed-precondition', errors.noHousehold);
  const household = asHousehold((await db.doc(`households/${hid}`).get()).data());
  if (!household?.memberIds.includes(uid)) {
    throw new HttpsError('permission-denied', errors.notInHousehold);
  }
  // With MonthFin Pro live, inviting a partner needs the owner's own Couple plan.
  const couplePaid = PRO_LIVE ? paysForCouple(await ownSubscription(uid), utcToday()) : null;
  const problem = inviteProblem(household, uid, couplePaid);
  const existing = await db.collection(`households/${hid}/invites`).get();
  if (problem) {
    // A household that's full has no use for an old code: it stops working.
    if (problem === 'full')
      await deleteCodes(
        existing.docs.map((d) => d.id),
        hid,
      );
    throw new HttpsError('failed-precondition', errors.invite[problem], { reason: problem });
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
  throw new HttpsError('unavailable', errors.noCode);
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
  const lang = requestLang(request);
  const errors = words(lang).errors;
  const uid = signedInUid(request.auth, lang);
  const memberId = request.data?.memberId;
  if (typeof memberId !== 'string' || !memberId || memberId.includes('/')) {
    throw new HttpsError('invalid-argument', errors.chooseWho);
  }
  const hid = (await db.doc(`users/${uid}`).get()).get('householdId');
  if (typeof hid !== 'string') throw new HttpsError('failed-precondition', errors.noHousehold);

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
  if (problem) throw new HttpsError('failed-precondition', errors.remove[problem]);
  return { removed: true };
});

/**
 * Join a household with an invite code. The person's profile then points at it. A code works
 * once: it is deleted as soon as someone joins with it. Three wrong codes pause joining for an
 * hour for that account (counted in the same transaction, so tries at once can't slip past).
 */
export const joinHousehold = onCall({ secrets: [resendKey] }, async (request) => {
  const lang = requestLang(request);
  const errors = words(lang).errors;
  const uid = signedInUid(request.auth, lang);
  const code = normalizeCode(request.data?.code);
  const name = cleanName(request.data?.name);
  if (!code) throw new HttpsError('invalid-argument', errors.codeShape);
  if (!name) throw new HttpsError('invalid-argument', errors.addName);
  const email = typeof request.auth?.token.email === 'string' ? request.auth.token.email : '';

  const attemptsRef = db.doc(`joinAttempts/${uid}`);
  type JoinOutcome = { householdId: string; joined?: boolean } | { problem: JoinProblem };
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
    return { householdId: invite.householdId, joined: true };
  });
  if ('problem' in outcome) {
    throw new HttpsError('failed-precondition', errors.join[outcome.problem]);
  }
  if (outcome.joined) await tellOwnerSomeoneJoined(outcome.householdId, name);
  return { householdId: outcome.householdId };
});

/**
 * Email the household's owner that someone joined with their code (a leaked code shows up at
 * once). Only to a confirmed address. A failure is logged, never shown to the person joining.
 */
async function tellOwnerSomeoneJoined(hid: string, memberName: string): Promise<void> {
  try {
    const household = asHousehold((await db.doc(`households/${hid}`).get()).data());
    if (!household) return;
    const owner = await getAuth().getUser(household.ownerId);
    if (!owner.email || !owner.emailVerified) return;
    const householdName = String((await db.doc(`households/${hid}`).get()).get('name') ?? '');
    const lang = await langFor(household.ownerId);
    await sendEmail(
      SENDERS.info,
      owner.email,
      memberJoinedEmail(
        await firstName(household.ownerId),
        memberName,
        householdName.slice(0, 60) || words(lang).yourBudget,
        new Date().getFullYear(),
        lang,
      ),
      'member-joined',
    );
  } catch (error) {
    logger.error('member joined email failed', { code: (error as { code?: string }).code });
  }
}

/**
 * Delete the signed-in person's account. If they were the only member, the household and all
 * of its data go too. Otherwise they leave it (the next member becomes the owner if needed);
 * entries they logged stay with the household. Their Coach chats and counters are deleted.
 */
export const deleteAccount = onCall({ secrets: [resendKey] }, async (request) => {
  const lang = requestLang(request);
  const uid = signedInUid(request.auth, lang);
  const userRef = db.doc(`users/${uid}`);
  // Read before everything goes: the "account deleted" email needs the address and name.
  const record = await getAuth()
    .getUser(uid)
    .catch(() => null);
  const name = await firstName(uid);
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
          // Their Couple plan doesn't pass to whoever stays (their store subscription is theirs).
          ...(asCouple((await householdRef.get()).get('couple'))?.ownerId === uid
            ? { couple: FieldValue.delete() }
            : {}),
          ...(plan.ownerId !== household.ownerId
            ? { [`members.${plan.ownerId}.role`]: 'owner' }
            : {}),
        });
      }
    }
  }

  // Coach chats and counters are the person's own: they go with the account.
  await db.recursiveDelete(db.doc(`coach/${uid}`));
  await db.doc(`subscriptions/${uid}`).delete();
  await db.doc(`joinAttempts/${uid}`).delete();
  await db.doc(`emailLog/${uid}`).delete();
  await db.recursiveDelete(userRef);
  await getAuth().deleteUser(uid);
  if (record?.email && record.emailVerified) {
    await sendEmail(
      SENDERS.info,
      record.email,
      accountDeletedEmail(name, new Date().getFullYear(), lang),
      'account-deleted',
    ).catch(() => undefined);
  }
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
    const loggedByName = household.members[loggedBy]?.name ?? '';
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
        notification: partnerMessage(loggedByName, await langFor(uid)),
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

/**
 * Coach: answer a question about the household's money. The app sends the month summary
 * (totals only, from buildCoachSummary) and the question; earlier messages of the chat are
 * read here. Only people who agreed in Meet Coach can ask. A question Coach can't answer is
 * not counted. Logs keep token counts only: never questions, answers or summaries.
 */
export const askCoach = onCall(
  { secrets: [anthropicKey], timeoutSeconds: 60, memory: '256MiB' },
  async (request) => {
    const lang = requestLang(request);
    const errors = words(lang).errors;
    const uid = signedInUid(request.auth, lang);
    const parsed = askCoachInput.safeParse(request.data);
    if (!parsed.success) {
      throw new HttpsError('invalid-argument', errors.questionLong);
    }
    const input = parsed.data;

    const user = await db.doc(`users/${uid}`).get();
    if (!user.get('coachConsentAt')) {
      throw new HttpsError('failed-precondition', errors.meetCoach);
    }

    const coachRef = db.doc(`coach/${uid}`);
    const threads = coachRef.collection('threads');
    const threadRef = input.threadId ? threads.doc(input.threadId) : threads.doc();
    if (input.threadId && !(await threadRef.get()).exists) {
      throw new HttpsError('not-found', errors.chatDeleted);
    }
    const dayKey = coachDayKey(Date.now(), input.timeZone);
    // MonthFin Pro (their own plan, or their partner's Couple): more questions and charts.
    const pro = PRO_LIVE
      ? hasPro({
          uid,
          own: await ownSubscription(uid),
          couple: await householdCouple(user.get('householdId')),
          today: utcToday(),
        })
      : false;

    // Count the question first, so two at once can't both slip past a limit.
    const reserved = await db.runTransaction(async (tx) => {
      const stored = asCoachState((await tx.get(coachRef)).data());
      const state = PRO_LIVE
        ? { ...stored, plan: pro ? ('pro' as const) : ('free' as const) }
        : stored;
      const result = reserveQuestion(state, dayKey, COACH_LIMITS);
      if (result.ok) tx.set(coachRef, result.state);
      return result;
    });
    if (!reserved.ok) {
      throw new HttpsError(
        'resource-exhausted',
        reserved.stop === 'paywall' ? errors.paywall : errors.dailyCap,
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
      const model = coachModel(pro);
      // Structured output: the reply is JSON with the answer and an optional chart.
      const ask = (askModel: string) =>
        client.messages.parse({
          model: askModel,
          max_tokens: COACH_MAX_TOKENS,
          thinking: coachThinking(askModel),
          output_config: { effort: 'low', format: zodOutputFormat(coachReply) },
          system: [
            // Same for everyone: cached. The summary changes, so it comes after.
            { type: 'text', text: COACH_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } },
            { type: 'text', text: summaryBlock(input.summary) },
          ],
          messages: claudeMessages(history, input.question),
        });
      let answeredBy = model;
      let response = await ask(model);
      // Garbled accents (rare): ask once more.
      const garbled = (reply: typeof response.parsed_output) =>
        !!reply && looksGarbled(`${reply.answer} ${reply.chart?.title ?? ''}`);
      if (garbled(response.parsed_output)) {
        answeredBy = retryModel(model);
        logger.info('askCoach: garbled answer, asking again', { model: answeredBy });
        response = await ask(answeredBy);
      }
      logger.info('askCoach: answered', {
        model: answeredBy,
        stop: response.stop_reason,
        inputTokens: response.usage.input_tokens,
        cachedTokens: response.usage.cache_read_input_tokens ?? 0,
        cacheWriteTokens: response.usage.cache_creation_input_tokens ?? 0,
        outputTokens: response.usage.output_tokens,
      });
      const reply = response.stop_reason === 'end_turn' ? response.parsed_output : null;
      if (reply && !garbled(reply)) {
        answer = reply.answer.trim();
        chart = checkChart(reply.chart, input.summary);
        if (reply.chart && !chart) logger.info('askCoach: chart dropped');
        // Charts in Coach's answers come with MonthFin Pro.
        if (chart && PRO_LIVE && !pro) {
          chart = null;
          answer = `${answer}\n\n${errors.chartsPro}`;
        }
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
      throw new HttpsError('unavailable', errors.coachUnavailable);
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
      throw new HttpsError('not-found', errors.chatDeleted);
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

async function sendEmail(
  from: string,
  to: string,
  email: Email,
  kind: string,
  headers?: Record<string, string>,
): Promise<void> {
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
      ...(headers ? { headers } : {}),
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

/**
 * The secret in a person's "Stop these emails" links (emailLog/{uid}.unsubscribeToken), made the
 * first time a reminder email goes out. Without it nobody can turn off someone else's emails.
 */
async function unsubscribeToken(uid: string): Promise<string> {
  const ref = db.doc(`emailLog/${uid}`);
  const saved = (await ref.get()).get('unsubscribeToken');
  if (typeof saved === 'string' && saved.length >= 32) return saved;
  const token = randomBytes(24).toString('hex');
  await ref.set({ unsubscribeToken: token }, { merge: true });
  return token;
}

/** A reminder email's unsubscribe link, and the headers for the mail app's own Unsubscribe. */
async function unsubscribeFor(
  uid: string,
  kind: UnsubscribeKind,
): Promise<{ page: string; headers: Record<string, string> }> {
  const links = unsubscribeLinks(uid, kind, await unsubscribeToken(uid));
  return {
    page: links.page,
    headers: {
      'List-Unsubscribe': `<${links.oneClick}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  };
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
  const lang = requestLang(request);
  const uid = signedInUid(request.auth, lang);
  const user = await getAuth().getUser(uid);
  if (!user.email || user.emailVerified) return { sent: false };
  if (!(await allowEmail(uid, 'verifySent'))) {
    throw new HttpsError('resource-exhausted', words(lang).errors.justSent);
  }
  const link = actionLink(await getAuth().generateEmailVerificationLink(user.email));
  const name = await firstName(uid);
  try {
    await sendEmail(
      SENDERS.verify,
      user.email,
      verifyEmail(name, link, new Date().getFullYear(), lang),
      'verify',
    );
  } catch {
    throw new HttpsError('unavailable', words(lang).errors.emailFailed);
  }
  return { sent: true };
});

/**
 * "Forgot password?": a reset email from reset@ with Firebase's reset link. Anyone can call it
 * (they're signed out), so the answer is the same whether or not the email has an account, and
 * each account gets at most 3 an hour.
 */
export const sendPasswordReset = onCall({ secrets: [resendKey] }, async (request) => {
  const lang = requestLang(request);
  const email = cleanEmail(request.data?.email);
  if (!email) throw new HttpsError('invalid-argument', words(lang).errors.validEmail);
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
      resetEmail(name, email, link, new Date().getFullYear(), lang),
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
          const unsubscribe = await unsubscribeFor(uid, 'payday');
          await sendEmail(
            SENDERS.info,
            user.email,
            paydayEmail(await firstName(uid), year, unsubscribe.page, await langFor(uid)),
            'payday',
            unsubscribe.headers,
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

/**
 * Month-end check-in email: on the 28th at 7 PM local time (like the phone's reminder), once a
 * month per person, from info@. Skipped when the month's check-in is already done, when "Check-in
 * email" is off, and for unconfirmed addresses. Runs every hour on the 28th and 29th (UTC), which
 * covers the 28th's evening in every time zone.
 */
export const checkinEmails = onSchedule(
  { schedule: '0 * 28,29 * *', timeZone: 'UTC', secrets: [resendKey] },
  async () => {
    const now = Date.now();
    const year = new Date(now).getFullYear();
    let sent = 0;
    const households = await db.collection('households').get();
    for (const doc of households.docs) {
      const household = asHousehold(doc.data());
      for (const uid of household?.memberIds ?? []) {
        const prefs = (await db.doc(`users/${uid}/private/reminders`).get()).data() ?? {};
        if (prefs.checkinEmail === false) continue;
        const timeZone = typeof prefs.timeZone === 'string' ? prefs.timeZone : '';
        if (localHour(now, timeZone) < CHECKIN_EMAIL_HOUR) continue;
        const lang = await langFor(uid);
        const due = checkinMonth(localDateKey(now, timeZone), lang);
        if (!due) continue;
        const logRef = db.doc(`emailLog/${uid}`);
        if ((await logRef.get()).get('checkinSentFor') === due.month) continue;
        if ((await db.doc(`households/${doc.id}/checkins/${due.month}`).get()).exists) continue;
        try {
          const user = await getAuth().getUser(uid);
          if (!user.email || !user.emailVerified) continue;
          // Marked first, so a retry of this run never sends twice.
          await logRef.set({ checkinSentFor: due.month }, { merge: true });
          const unsubscribe = await unsubscribeFor(uid, 'checkin');
          await sendEmail(
            SENDERS.info,
            user.email,
            checkinEmail(
              await firstName(uid),
              due.label,
              due.nextLabel,
              year,
              unsubscribe.page,
              lang,
            ),
            'checkin',
            unsubscribe.headers,
          );
          sent += 1;
        } catch (error) {
          logger.error('check-in email failed', { code: (error as { code?: string }).code });
        }
      }
    }
    logger.info('checkinEmails', { sent });
  },
);

/**
 * "Stop payday emails" / "Stop check-in emails": from the page the email's link opens
 * (web/email/unsubscribe, which posts here) and from the mail app's own Unsubscribe button
 * (one-click: a POST to the List-Unsubscribe address). Only POST changes anything, so a link
 * scanner opening the email can't unsubscribe anyone. Needs the person's secret token.
 */
export const emailUnsubscribe = onRequest(
  { cors: ['https://www.monthfin.com', 'https://monthfin.web.app'] },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ ok: false });
      return;
    }
    const body =
      req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body) ? req.body : {};
    const pick = (name: string): string => {
      const value = body[name] ?? req.query[name];
      return typeof value === 'string' ? value : '';
    };
    const uid = pick('u');
    const kind = pick('k');
    const token = pick('t');
    if (!/^[A-Za-z0-9]{1,128}$/.test(uid) || !isUnsubscribeKind(kind) || !token) {
      res.status(400).json({ ok: false });
      return;
    }
    const saved = (await db.doc(`emailLog/${uid}`).get()).get('unsubscribeToken');
    const matches =
      typeof saved === 'string' &&
      saved.length === token.length &&
      timingSafeEqual(Buffer.from(saved), Buffer.from(token));
    if (!matches) {
      res.status(403).json({ ok: false });
      return;
    }
    await db
      .doc(`users/${uid}/private/reminders`)
      .set({ [UNSUBSCRIBE_KINDS[kind]]: false }, { merge: true });
    logger.info('unsubscribed', { kind });
    res.json({ ok: true, kind });
  },
);

/**
 * "Your password was changed": the reset page calls this right after saving a new password.
 * Anyone can call it, so it only sends when Firebase shows that account's password really
 * changed in the last few minutes, and once per change. Same answer either way.
 */
export const passwordChanged = onCall({ secrets: [resendKey] }, async (request) => {
  const email = cleanEmail(request.data?.email);
  if (!email) return { ok: true };
  try {
    const user = await getAuth().getUserByEmail(email);
    const changedMs = freshPasswordChange(
      { tokensValidAfterTime: user.tokensValidAfterTime, creationTime: user.metadata.creationTime },
      Date.now(),
    );
    if (changedMs === null || !user.email) return { ok: true };
    const logRef = db.doc(`emailLog/${user.uid}`);
    const first = await db.runTransaction(async (tx) => {
      if ((await tx.get(logRef)).get('passwordChangedFor') === changedMs) return false;
      tx.set(logRef, { passwordChangedFor: changedMs }, { merge: true });
      return true;
    });
    if (!first) return { ok: true };
    await sendEmail(
      SENDERS.reset,
      user.email,
      passwordChangedEmail(
        await firstName(user.uid),
        user.email,
        new Date().getFullYear(),
        await langFor(user.uid),
      ),
      'password-changed',
    );
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code !== 'auth/user-not-found') logger.error('passwordChanged failed', { code });
  }
  return { ok: true };
});

/**
 * Welcome email, once: when onboarding is done (users/{uid}.onboardedAt is set, whether they set
 * up a budget or joined one with a code). Only to a confirmed address.
 */
export const welcomeEmails = onDocumentWritten(
  { document: 'users/{uid}', secrets: [resendKey] },
  async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();
    if (!after?.onboardedAt || before?.onboardedAt) return;
    const uid = event.params.uid;
    const logRef = db.doc(`emailLog/${uid}`);
    try {
      const user = await getAuth().getUser(uid);
      if (!user.email || !user.emailVerified) return;
      const first = await db.runTransaction(async (tx) => {
        if ((await tx.get(logRef)).get('welcomeSent')) return false;
        tx.set(logRef, { welcomeSent: true }, { merge: true });
        return true;
      });
      if (!first) return;
      const hid = typeof after.householdId === 'string' ? after.householdId : '';
      const household = hid ? asHousehold((await db.doc(`households/${hid}`).get()).data()) : null;
      const joined = !!household && household.ownerId !== uid;
      const name = typeof after.name === 'string' ? after.name.slice(0, 60) : '';
      await sendEmail(
        SENDERS.info,
        user.email,
        welcomeEmail(name, joined, new Date().getFullYear(), userLang(after)),
        'welcome',
      );
    } catch (error) {
      logger.error('welcome email failed', { code: (error as { code?: string }).code });
    }
  },
);

/**
 * Kudos email when someone earns new wins (badges): goal halfway and reached, streaks, debts
 * paid off, check-ins, best month, under plan. The app adds each new badge to
 * users/{uid}/private/wins; wins saved together share one email. The very first save (wins that
 * were already true when the app started counting) sends nothing, like the app's quiet first run.
 * At most 3 a day; only to a confirmed address; off with "Wins email" or the email's link.
 */
export const winsEmails = onDocumentWritten(
  { document: 'users/{uid}/private/wins', secrets: [resendKey] },
  async (event) => {
    const before = event.data?.before;
    const after = event.data?.after;
    if (!before?.exists || !after?.exists) return;
    const fresh = newWinIds(before.get('earned'), after.get('earned'));
    if (fresh.length === 0) return;
    const uid = event.params.uid;
    try {
      const prefs = (await db.doc(`users/${uid}/private/reminders`).get()).data() ?? {};
      if (prefs.winsEmail === false) return;
      const user = await getAuth().getUser(uid);
      if (!user.email || !user.emailVerified) return;

      // Goal names, for "Halfway to Vacation".
      const goalNames: Record<string, string> = {};
      const profile = (await db.doc(`users/${uid}`).get()).data();
      const lang = userLang(profile);
      const hid = profile?.householdId;
      if (typeof hid === 'string' && fresh.some((id) => id.startsWith('goal-'))) {
        const goals = await db.collection(`households/${hid}/goals`).get();
        for (const goal of goals.docs) goalNames[goal.id] = String(goal.get('name') ?? '');
      }
      const wins = fresh
        .map((id) => winWords(id, goalNames, lang))
        .filter((win): win is WinWords => win !== null);
      if (wins.length === 0) return;

      const timeZone = typeof prefs.timeZone === 'string' ? prefs.timeZone : '';
      const today = localDateKey(Date.now(), timeZone);
      const logRef = db.doc(`emailLog/${uid}`);
      const allowed = await db.runTransaction(async (tx) => {
        const log = (await tx.get(logRef)).get('winsSent');
        const count = log?.day === today && typeof log.count === 'number' ? log.count : 0;
        if (count >= MAX_WINS_EMAILS_PER_DAY) return false;
        tx.set(logRef, { winsSent: { day: today, count: count + 1 } }, { merge: true });
        return true;
      });
      if (!allowed) return;

      const unsubscribe = await unsubscribeFor(uid, 'wins');
      await sendEmail(
        SENDERS.info,
        user.email,
        winsEmail(await firstName(uid), wins, new Date().getFullYear(), unsubscribe.page, lang),
        'wins',
        unsubscribe.headers,
      );
    } catch (error) {
      logger.error('wins email failed', { code: (error as { code?: string }).code });
    }
  },
);

/**
 * Every morning, check households whose owner's MonthFin Pro Couple plan has ended (the store
 * stopped renewing it). The day after: one calm email to the partner and one to the owner; the
 * partner keeps Pro and the shared budget for COUPLE_GRACE_DAYS (7). After that, the partner
 * moves to their own free budget (like being removed, with a note saying why; their entries
 * stay) and the household becomes "Just me". Renewing in time moves expiresOn forward, so
 * nothing happens. Logs only counts.
 */
export const coupleEndings = onSchedule(
  { schedule: 'every day 06:00', timeZone: 'America/New_York', secrets: [resendKey] },
  async () => {
    const today = utcToday();
    const ended = await db.collection('households').where('couple.expiresOn', '<', today).get();
    let notified = 0;
    let finished = 0;
    for (const doc of ended.docs) {
      const couple = asCouple(doc.get('couple'));
      const household = asHousehold(doc.data());
      if (!couple || !household) continue;
      const step = coupleStep(couple, today);
      const partners = household.memberIds.filter((id) => id !== couple.ownerId);
      try {
        if (step === 'notify') {
          await sendCoupleEndedEmails(household, couple, partners);
          await doc.ref.update({ 'couple.endNoticeFor': couple.expiresOn });
          notified++;
        } else if (step === 'end') {
          await endCouple(doc.ref, couple, partners);
          finished++;
        }
      } catch (error) {
        logger.error('coupleEndings: household failed', {
          code: (error as { code?: string }).code,
        });
      }
    }
    logger.info('coupleEndings: done', { checked: ended.size, notified, finished });
  },
);

/** The two "Couple plan ended" emails, to confirmed addresses only. */
async function sendCoupleEndedEmails(
  household: HouseholdDoc,
  couple: HouseholdCouple,
  partners: string[],
): Promise<void> {
  const lastDay = graceEndsOn(couple);
  const year = new Date().getFullYear();
  const nameOf = (id: string) => household.members[id]?.name ?? '';
  const send = async (uid: string, email: (lang: Lang) => Email, kind: string) => {
    const record = await getAuth()
      .getUser(uid)
      .catch(() => null);
    if (record?.email && record.emailVerified) {
      await sendEmail(SENDERS.info, record.email, email(await langFor(uid)), kind);
    }
  };
  for (const partner of partners) {
    await send(
      partner,
      (lang) =>
        coupleEndedPartnerEmail(nameOf(partner), nameOf(couple.ownerId), lastDay, year, lang),
      'couple-ended-partner',
    );
  }
  await send(
    couple.ownerId,
    (lang) =>
      coupleEndedOwnerEmail(nameOf(couple.ownerId), nameOf(partners[0] ?? ''), lastDay, year, lang),
    'couple-ended-owner',
  );
}

/**
 * The grace days are over: each partner leaves for their own free budget (a removedFrom note
 * with reason 'plan-ended', so their app explains it), and the household is "Just me" again.
 */
async function endCouple(
  householdRef: FirebaseFirestore.DocumentReference,
  couple: HouseholdCouple,
  partners: string[],
): Promise<void> {
  await db.runTransaction(async (tx) => {
    const household = asHousehold((await tx.get(householdRef)).data());
    const current = asCouple((await tx.get(householdRef)).get('couple'));
    // Renewed (or changed) since the query: leave it.
    if (!household || current?.expiresOn !== couple.expiresOn) return;
    const members = await Promise.all(partners.map((id) => tx.get(db.doc(`users/${id}`))));
    const note = removedNote(household);
    tx.update(householdRef, {
      memberIds: household.memberIds.filter((id) => !partners.includes(id)),
      ...Object.fromEntries(partners.map((id) => [`members.${id}`, FieldValue.delete()])),
      couple: FieldValue.delete(),
      audience: 'solo',
    });
    for (const member of members) {
      if (member.exists && member.get('householdId') === householdRef.id) {
        tx.update(member.ref, {
          householdId: FieldValue.delete(),
          onboardedAt: FieldValue.delete(),
          removedFrom: { ...note, reason: 'plan-ended', at: FieldValue.serverTimestamp() },
        });
      }
    }
  });
  // Codes for a partner no longer work.
  const codes = await db.collection(`households/${householdRef.id}/invites`).get();
  await deleteCodes(
    codes.docs.map((d) => d.id),
    householdRef.id,
  );
}
