// MonthFin Cloud Functions. The security rules stop anyone from adding themselves to a household
// or deleting one, so these run on the server with admin access and check everything
// themselves. They never log money amounts, and push messages never contain them.

import { langOf, userLang, words, type Lang } from './words';
import {
  ADMIN_TWO_STEP_REQUIRED,
  cleanAppConfig,
  cleanCoachSettings,
  cleanFeatures,
  FEATURE_KEYS,
  readCoachSettings,
  alertsFor,
  asAdmin,
  browserName,
  canDo,
  coachCost,
  countByDay,
  dayKey as statsDay,
  DEFAULT_COACH_COST_LIMIT,
  deviceLabel,
  funnel,
  isAdminAction,
  JOBS,
  jobStatus,
  lastDays,
  loginMethods,
  modelName,
  passedTwoStep,
  searchEmail,
  subscriptionEventKey,
  subscriptionOverview,
  tally,
  userRow,
  wantsAdminEmails,
  addEmailNote,
  emailNotes,
  activityId,
  countLoggers,
  crashKey,
  cleanPausedEmails,
  PAUSABLE_EMAILS,
  type EmailResult,
  type PausableEmail,
  type Admin,
  type AdminRole,
  type JobName,
  type JobRun,
  type ModelTokens,
} from './admin';
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';

import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { onDocumentCreated, onDocumentWritten } from 'firebase-functions/v2/firestore';
import {
  HttpsError,
  onCall as onCallRaw,
  onRequest,
  type CallableOptions,
  type CallableRequest,
} from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { setGlobalOptions } from 'firebase-functions/v2';
import { logger } from 'firebase-functions';
import { defineSecret } from 'firebase-functions/params';

import {
  asCoachState,
  askCoachInput,
  chatCutoffMs,
  checkChart,
  COACH_NOTES_MAX,
  notesBlock,
  sampleSummary,
  checkLink,
  claudeMessages,
  coachReply,
  coachDayKey,
  COACH_DAILY_LIMIT,
  COACH_LIMITS,
  COACH_HISTORY_MESSAGES,
  coachModel,
  coachModelInfo,
  coachRequest,
  COACH_MODEL_LIST,
  looksGarbled,
  retryModel,
  COACH_SYSTEM_PROMPT,
  limitsBlock,
  questionsLeft,
  refundQuestion,
  reserveQuestion,
  summaryBlock,
  threadTitle,
  type CoachChart,
  type CoachLink,
  type StoredMessage,
} from './coach';

import {
  APP_LINK,
  opensAppLinks,
  accountDeletedEmail,
  adminAlertEmail,
  adminFeedbackEmail,
  BLOCKABLE_KINDS,
  cleanReply,
  feedbackReplyEmail,
  emailBlockKey,
  webhookBlock,
  webhookSignatureValid,
  adminDigestEmail,
  actionLink,
  checkinEmail,
  checkinMonth,
  coupleEndedOwnerEmail,
  coupleEndedPartnerEmail,
  giftEndedEmail,
  planGivenEmail,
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
  coupleCopy,
  asSubscription,
  coupleStep,
  graceEndsOn,
  planNow,
  paysForCouple,
  PRO_LIVE,
  GIFT_MONTHS,
  giftPlan,
  keepGiven,
  type HouseholdCouple,
  type OwnSubscription,
} from './plans';
import { eventUids, subscriptionFromSubscriber, webhookAuthValid } from './revenuecat';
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

/**
 * Counts an unexpected error (a bug or an outage, not a refusal like "Log in first") for the
 * admin dashboard's System health, by function. Never the request or the person.
 */
async function countServerError(error: unknown): Promise<void> {
  const name = process.env.FUNCTION_TARGET ?? process.env.K_SERVICE ?? 'unknown';
  logger.error('unexpected error', {
    name,
    code: String((error as { code?: unknown }).code ?? 'none'),
  });
  await bumpStats({ errors: { [name]: FieldValue.increment(1) } });
}

type CallHandler<T> = (request: CallableRequest) => Promise<T> | T;

/** Firebase's onCall, except that unexpected errors are counted; every callable here uses it. */
function onCall<T>(handler: CallHandler<T>): ReturnType<typeof onCallRaw>;
function onCall<T>(options: CallableOptions, handler: CallHandler<T>): ReturnType<typeof onCallRaw>;
function onCall<T>(a: CallableOptions | CallHandler<T>, b?: CallHandler<T>) {
  const options = typeof a === 'function' ? {} : a;
  const handler = (typeof a === 'function' ? a : b) as CallHandler<T>;
  return onCallRaw(options, async (request: CallableRequest) => {
    try {
      return await handler(request);
    } catch (error) {
      if (!(error instanceof HttpsError)) await countServerError(error);
      throw error;
    }
  });
}

/**
 * Counts for the admin dashboard, one document per UTC day (`adminStats/{day}`): Coach questions
 * and tokens, emails sent and failed, unsubscribes. Only numbers: never text, amounts or who.
 * A failure here never breaks the feature that counted.
 */
async function bumpStats(fields: Record<string, unknown>): Promise<void> {
  await db
    .doc(`adminStats/${statsDay(Date.now())}`)
    .set(fields, { merge: true })
    .catch((error) =>
      logger.warn('adminStats failed', { code: (error as { code?: string }).code }),
    );
}

/**
 * Runs a scheduled job and remembers how it went in `adminJobs/{name}` (when, ok or not, how
 * long, an error code), so the dashboard and the alerts can tell a job that stopped running.
 * The error is thrown again, so Cloud Scheduler still sees the failure.
 */
function trackJob(name: JobName, run: () => Promise<void>): () => Promise<void> {
  return async () => {
    const started = Date.now();
    const record = (fields: Record<string, unknown>) =>
      db
        .doc(`adminJobs/${name}`)
        .set({ lastRunAt: Timestamp.fromMillis(started), ms: Date.now() - started, ...fields })
        .catch((error) =>
          logger.warn('adminJobs failed', { code: (error as { code?: string }).code }),
        );
    try {
      await run();
      await record({ lastOk: true });
    } catch (error) {
      const code = (error as { code?: unknown }).code;
      await record({ lastOk: false, lastError: typeof code === 'string' ? code : 'error' });
      await countServerError(error);
      throw error;
    }
  };
}

/** One Claude call's tokens, by model, for Coach's cost on the dashboard. */
async function countCoachTokens(
  model: string,
  usage: {
    input_tokens: number;
    output_tokens: number;
    cache_read_input_tokens?: number | null;
    cache_creation_input_tokens?: number | null;
  },
): Promise<void> {
  await bumpStats({
    coach: {
      models: {
        [model]: {
          questions: FieldValue.increment(1),
          input: FieldValue.increment(usage.input_tokens),
          cacheRead: FieldValue.increment(usage.cache_read_input_tokens ?? 0),
          cacheWrite: FieldValue.increment(usage.cache_creation_input_tokens ?? 0),
          output: FieldValue.increment(usage.output_tokens),
        },
      },
    },
  });
}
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
        await appLinkFor(household.ownerId, '/household'),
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
  await deleteEverythingOf(uid, lang);
  return { deleted: true };
});

/**
 * Everything deleteAccount does, for one person: from the app (their own account) or from the
 * admin dashboard (a deletion asked for by email). The goodbye email is in `lang`.
 */
async function deleteEverythingOf(uid: string, lang: Lang): Promise<void> {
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
  const feedback = await db.collection('feedback').where('uid', '==', uid).select().get();
  await Promise.all(feedback.docs.map((d) => d.ref.delete()));
  if (record?.email) {
    await db.doc(`emailBlocks/${emailBlockKey(record.email)}`).delete();
    await db.doc(`emailHistory/${emailBlockKey(record.email)}`).delete();
  }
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
}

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

/** The dashboard's Coach settings: `config/app.coach` and the notes in `adminSettings/coach`. */
async function coachSettings() {
  const [app, notes] = await Promise.all([
    db.doc('config/app').get(),
    db.doc('adminSettings/coach').get(),
  ]);
  return readCoachSettings(app.data(), notes.data());
}

/** One question to Claude, in structured output (the answer, an optional chart and link). */
function askClaude(
  client: Anthropic,
  model: string,
  limits: string,
  notes: string,
  summary: string,
  history: StoredMessage[],
  question: string,
) {
  const request = coachRequest(model);
  return client.messages.parse({
    model,
    // Thinking off where the model allows it, low effort where it has one (coachRequest).
    max_tokens: request.max_tokens,
    ...(request.thinking ? { thinking: request.thinking } : {}),
    output_config: {
      ...(request.effort ? { effort: 'low' as const } : {}),
      format: zodOutputFormat(coachReply),
    },
    system: [
      // Same for everyone: cached. The team's notes and the summary change, so they come after.
      { type: 'text', text: COACH_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } },
      { type: 'text', text: limits },
      ...(notes ? [{ type: 'text' as const, text: notesBlock(notes) }] : []),
      { type: 'text', text: summaryBlock(summary) },
    ],
    messages: claudeMessages(history, question),
  });
}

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

    // The dashboard's Coach switches: resting, a lower daily limit, the team's notes.
    const settings = await coachSettings();
    if (!settings.on) {
      throw new HttpsError('unavailable', errors.coachPaused, { reason: 'paused' });
    }

    const coachRef = db.doc(`coach/${uid}`);
    const threads = coachRef.collection('threads');
    const threadRef = input.threadId ? threads.doc(input.threadId) : threads.doc();
    if (input.threadId && !(await threadRef.get()).exists) {
      throw new HttpsError('not-found', errors.chatDeleted);
    }
    const dayKey = coachDayKey(Date.now(), input.timeZone);
    // MonthFin Essential's questions, as set on the dashboard (30 a month by default).
    const free = { limit: settings.freeLimit, period: settings.freePeriod };
    // Their plan today: none (no trial or plan) can't ask; MonthFin Essential counts its
    // questions; MonthFin Pro (their own, or their partner's Couple) gets more and charts.
    const plan = PRO_LIVE
      ? planNow({
          uid,
          own: await ownSubscription(uid),
          couple: await householdCouple(user.get('householdId')),
          today: utcToday(),
        })
      : 'single';
    if (plan === 'none') {
      throw new HttpsError('resource-exhausted', errors.noPlan, { reason: 'no-plan' });
    }
    const pro = plan === 'single' || plan === 'couple';

    // Count the question first, so two at once can't both slip past a limit.
    const reserved = await db.runTransaction(async (tx) => {
      const stored = asCoachState((await tx.get(coachRef)).data());
      const state = PRO_LIVE
        ? { ...stored, plan: pro ? ('pro' as const) : ('free' as const) }
        : stored;
      const result = reserveQuestion(
        state,
        dayKey,
        COACH_LIMITS,
        settings.dailyLimit,
        free,
        settings.proLimit,
      );
      if (result.ok) tx.set(coachRef, result.state);
      return result;
    });
    if (!reserved.ok) {
      throw new HttpsError(
        'resource-exhausted',
        reserved.stop === 'paywall'
          ? free.period === 'day'
            ? errors.paywallToday
            : errors.paywall
          : reserved.stop === 'month-cap'
            ? errors.monthCap
            : errors.dailyCap,
        { reason: reserved.stop },
      );
    }
    const refund = () =>
      db.runTransaction(async (tx) => {
        const state = asCoachState((await tx.get(coachRef)).data());
        tx.set(coachRef, refundQuestion(state, dayKey, free.period));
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
    let link: CoachLink | null = null;
    try {
      const client = new Anthropic({
        apiKey: anthropicKey.value(),
        maxRetries: 2,
        timeout: 45_000,
      });
      const model = coachModel(pro, { free: settings.freeModel, pro: settings.proModel });
      const ask = (askModel: string) =>
        askClaude(
          client,
          askModel,
          limitsBlock(free, settings.dailyLimit, settings.proLimit),
          settings.notes,
          input.summary,
          history,
          input.question,
        );
      let answeredBy = model;
      let response = await ask(model);
      await countCoachTokens(model, response.usage);
      // Garbled accents (rare): ask once more.
      const garbled = (reply: typeof response.parsed_output) =>
        !!reply && looksGarbled(`${reply.answer} ${reply.chart?.title ?? ''}`);
      if (garbled(response.parsed_output)) {
        answeredBy = retryModel(model);
        logger.info('askCoach: garbled answer, asking again', { model: answeredBy });
        response = await ask(answeredBy);
        await countCoachTokens(answeredBy, response.usage);
        await bumpStats({ coach: { retries: FieldValue.increment(1) } });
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
        // The person's own numbers count too (a price they are saving for).
        const asked = [
          ...history.filter((m) => m.role === 'user').map((m) => m.text),
          input.question,
        ];
        chart = checkChart(reply.chart, input.summary, asked);
        if (reply.chart && !chart) logger.info('askCoach: chart dropped');
        // Charts in Coach's answers come with MonthFin Pro.
        if (chart && PRO_LIVE && !pro) {
          chart = null;
          answer = `${answer}\n\n${errors.chartsPro}`;
        }
        // One page of monthfin.com to read more (a guide, Help, Privacy or Terms), or none.
        link = checkLink(reply.link, !!chart);
        if (reply.link && !link) logger.info('askCoach: link dropped');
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
      await bumpStats({ coach: { failures: FieldValue.increment(1) } });
      throw new HttpsError('unavailable', errors.coachUnavailable);
    }
    await bumpStats({ coach: { questions: FieldValue.increment(1) } });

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
      ...(link ? { link } : {}),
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
      link,
      left: questionsLeft(reserved.state, dayKey, free, settings.dailyLimit, settings.proLimit),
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
  trackJob('cleanCoachChats', async () => {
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
  }),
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
  // A kind the owner paused for everyone (App page) isn't sent.
  if ((await pausedEmails())[kind as PausableEmail]) {
    logger.info('email skipped: paused on the dashboard', { kind });
    await bumpStats({ emailPaused: { [kind]: FieldValue.increment(1) } });
    await noteEmail(to, kind, 'paused');
    return;
  }
  // An address that bounced or marked us as spam gets no more reminder emails.
  if (
    BLOCKABLE_KINDS.includes(kind) &&
    (await db.doc(`emailBlocks/${emailBlockKey(to)}`).get()).exists
  ) {
    logger.info('email skipped: address blocked', { kind });
    await bumpStats({ emailBlocked: { [kind]: FieldValue.increment(1) } });
    await noteEmail(to, kind, 'blocked');
    return;
  }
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
    await bumpStats({ emailFailed: { [kind]: FieldValue.increment(1) } });
    await noteEmail(to, kind, 'failed');
    throw new Error(`Resend answered ${response.status}`);
  }
  logger.info('email sent', { kind });
  await bumpStats({ emailSent: { [kind]: FieldValue.increment(1) } });
  await noteEmail(to, kind, 'sent');
}

/** Kinds paused on the App page, read at most once a minute per server. */
let pausedCache: { at: number; paused: Record<PausableEmail, boolean> } | null = null;
async function pausedEmails(): Promise<Record<PausableEmail, boolean>> {
  if (pausedCache && Date.now() - pausedCache.at < 60_000) return pausedCache.paused;
  const paused = cleanPausedEmails((await db.doc('adminSettings/emails').get()).get('paused'));
  pausedCache = { at: Date.now(), paused };
  return paused;
}

/**
 * Keeps the person's last 30 emails (kind, time, result) for Support, under the same hash of
 * the address as `emailBlocks`: never the address or the email's text. Admin emails are left
 * out. Never stops an email: a failure here is only logged.
 */
async function noteEmail(to: string, kind: string, result: EmailResult): Promise<void> {
  // Admin emails aren't kept, nor the one sent after an account is deleted.
  if (kind.startsWith('admin-') || kind === 'account-deleted') return;
  try {
    const ref = db.doc(`emailHistory/${emailBlockKey(to)}`);
    await db.runTransaction(async (tx) => {
      const recent = addEmailNote((await tx.get(ref)).get('recent'), {
        kind,
        at: Date.now(),
        result,
      });
      tx.set(ref, { recent });
    });
  } catch (error) {
    logger.warn('email history not saved', { kind, type: (error as Error)?.name });
  }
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
/** The monthfin.app link to a page, when this person's phone opens such links in MonthFin. */
async function appLinkFor(uid: string, path: string): Promise<string | undefined> {
  const device = (await db.doc(`users/${uid}`).get()).get('device');
  return opensAppLinks(device) ? `${APP_LINK}${path}` : undefined;
}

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
  return { sent: await sendVerifyTo(uid, lang) };
});

/** The "Confirm your email" email for one account; false when it's confirmed already. */
async function sendVerifyTo(uid: string, lang: Lang): Promise<boolean> {
  const user = await getAuth().getUser(uid);
  if (!user.email || user.emailVerified) return false;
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
  return true;
}

/**
 * "Forgot password?": a reset email from reset@ with Firebase's reset link. Anyone can call it
 * (they're signed out), so the answer is the same whether or not the email has an account, and
 * each account gets at most 3 an hour.
 */
export const sendPasswordReset = onCall({ secrets: [resendKey] }, async (request) => {
  const lang = requestLang(request);
  const email = cleanEmail(request.data?.email);
  if (!email) throw new HttpsError('invalid-argument', words(lang).errors.validEmail);
  await sendResetTo(email, lang);
  return { ok: true };
});

/**
 * The "Reset your password" email. 'sent', or why not: no such account, no password (Apple or
 * Google login), or 3 already this hour.
 */
async function sendResetTo(
  email: string,
  lang: Lang,
): Promise<'sent' | 'no-account' | 'no-password' | 'limit' | 'failed'> {
  try {
    const user = await getAuth().getUserByEmail(email);
    // Only accounts that sign in with a password have one to reset.
    if (!user.providerData.some((p) => p.providerId === 'password')) return 'no-password';
    if (!(await allowEmail(user.uid, 'resetSent'))) return 'limit';
    const link = actionLink(await getAuth().generatePasswordResetLink(email));
    const name = await firstName(user.uid);
    await sendEmail(
      SENDERS.reset,
      email,
      resetEmail(name, email, link, new Date().getFullYear(), lang),
      'reset',
    );
    return 'sent';
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === 'auth/user-not-found') return 'no-account';
    logger.error('sendPasswordReset failed', { code });
    return 'failed';
  }
}

/**
 * Every hour: on a payday (a repeating income with reminders on), email each member of that
 * household at 9 AM their time, once that day, from info@. Only verified addresses, and only if
 * "Payday email" is on (Profile -> Reminders; on unless turned off). No amounts.
 */
export const paydayEmails = onSchedule(
  { schedule: 'every 1 hours', secrets: [resendKey] },
  trackJob('paydayEmails', async () => {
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
            paydayEmail(
              await firstName(uid),
              year,
              unsubscribe.page,
              await langFor(uid),
              await appLinkFor(uid, '/paychecks'),
            ),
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
  }),
);

/**
 * Month-end check-in email, at 7 PM local time (like the phone's reminder), from info@: 2 days
 * before the month ends, then on the 1st, 3rd and 5th of the next month, at most once a day.
 * Stops once someone in the household checks in for the month or keeps its plan (any
 * `checkins/{month}` doc). Skipped for a month with no entries, when "Check-in email" is off,
 * and for unconfirmed addresses. Runs every hour on the days that can be a check-in day
 * somewhere (UTC 1st-6th and 25th-31st).
 */
export const checkinEmails = onSchedule(
  { schedule: '0 * 1-6,25-31 * *', timeZone: 'UTC', secrets: [resendKey] },
  trackJob('checkinEmails', async () => {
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
        const today = localDateKey(now, timeZone);
        const due = checkinMonth(today, lang);
        if (!due) continue;
        const logRef = db.doc(`emailLog/${uid}`);
        if ((await logRef.get()).get('checkinSentOn') === today) continue;
        if ((await db.doc(`households/${doc.id}/checkins/${due.month}`).get()).exists) continue;
        const summary = await db.doc(`households/${doc.id}/months/${due.month}`).get();
        if (!((summary.get('entryCount') ?? 0) > 0)) continue;
        try {
          const user = await getAuth().getUser(uid);
          if (!user.email || !user.emailVerified) continue;
          // Marked first, so a retry of this run never sends twice.
          await logRef.set({ checkinSentOn: today }, { merge: true });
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
              due.late,
              await appLinkFor(uid, `/checkin`),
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
  }),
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
    await bumpStats({ unsubscribed: { [kind]: FieldValue.increment(1) } });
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
        welcomeEmail(
          name,
          joined,
          new Date().getFullYear(),
          userLang(after),
          opensAppLinks(after.device) ? `${APP_LINK}/` : undefined,
        ),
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
  trackJob('coupleEndings', async () => {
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
    // Plans the team gave that ended yesterday get their email here too.
    const giftsEnded = await sendGiftEndedEmails(today);
    logger.info('coupleEndings: done', { checked: ended.size, notified, finished, giftsEnded });
  }),
);

/**
 * One email to a person, by uid: only to a confirmed address, in their language, with their
 * first name. Never throws (a failed email is logged and counted by sendEmail).
 */
async function emailPerson(
  uid: string,
  email: (name: string, lang: Lang) => Email,
  kind: string,
): Promise<void> {
  try {
    const record = await getAuth()
      .getUser(uid)
      .catch(() => null);
    if (!record?.email || !record.emailVerified) return;
    const name = String((await db.doc(`users/${uid}`).get()).get('name') ?? '');
    await sendEmail(SENDERS.info, record.email, email(name, await langFor(uid)), kind);
  } catch (error) {
    logger.error('emailPerson failed', { kind, code: (error as { code?: string }).code });
  }
}

/**
 * Plans the team gave (Support → Give a plan) whose last day has passed: one "Your gift has
 * ended" email each, the day after, once (`emailLog/{uid}.giftEndedFor` holds the end day).
 * A real purchase replaces the gift (no longer `given`), so it gets no email.
 */
async function sendGiftEndedEmails(today: string): Promise<number> {
  const given = await db.collection('subscriptions').where('given', '==', true).get();
  let sent = 0;
  for (const doc of given.docs) {
    const sub = asSubscription(doc.data());
    if (!sub?.given || sub.expiresOn >= today) continue;
    const logRef = db.doc(`emailLog/${doc.id}`);
    if ((await logRef.get()).get('giftEndedFor') === sub.expiresOn) continue;
    // Marked first, so a retry never sends it twice.
    await logRef.set({ giftEndedFor: sub.expiresOn }, { merge: true });
    await emailPerson(
      doc.id,
      (name, lang) => giftEndedEmail(name, sub.plan, new Date().getFullYear(), lang),
      'gift-ended',
    );
    sent++;
  }
  return sent;
}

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

// ---------------------------------------------------------------------------------------------
// Admin dashboard (admin.monthfin.com). Josue's rules: admins are added by hand in Firebase (an
// Authentication user plus `admins/{uid}` with a role), nobody signs up online, and admins
// never see anyone's money: no entries, amounts, notes, budgets, debts, goals, household names
// or Coach chats. Only counts and account status. Every action is written to `adminLog`.

/**
 * The signed-in admin, or an error for anyone not in `admins`. Every admin function also needs
 * a login that passed the second step (an authenticator app code); only `adminMe` doesn't, so
 * the dashboard can show the setup (`details.reason` 'two-step').
 */
async function requireAdmin(
  auth: { uid: string; token: Record<string, unknown> } | undefined,
  options: { twoStep?: boolean } = {},
): Promise<{ uid: string; email: string; admin: Admin; twoStep: boolean }> {
  if (!auth?.uid) throw new HttpsError('unauthenticated', 'Log in first.');
  const admin = asAdmin((await db.doc(`admins/${auth.uid}`).get()).data());
  if (!admin) throw new HttpsError('permission-denied', 'No access.');
  const twoStep = passedTwoStep(auth.token);
  if (ADMIN_TWO_STEP_REQUIRED && options.twoStep !== false && !twoStep) {
    throw new HttpsError('permission-denied', 'Log in with your authenticator app code.', {
      reason: 'two-step',
    });
  }
  return { uid: auth.uid, email: String(auth.token.email ?? ''), admin, twoStep };
}

/** Admin uids, left out of every count (their logins aren't customers). */
async function adminIds(): Promise<Set<string>> {
  return new Set((await db.collection('admins').select().get()).docs.map((d) => d.id));
}

/** Every Firebase Auth account, page by page. */
async function allAuthUsers() {
  const users: Awaited<ReturnType<ReturnType<typeof getAuth>['listUsers']>>['users'] = [];
  let pageToken: string | undefined;
  do {
    const page = await getAuth().listUsers(1000, pageToken);
    users.push(...page.users);
    pageToken = page.pageToken;
  } while (pageToken);
  return users;
}

/** Everyone but the admins, with the profile fields asked for. */
async function customers(fields: string[]) {
  const admins = await adminIds();
  const people = (await allAuthUsers()).filter((u) => !admins.has(u.uid));
  const ids = new Set(people.map((u) => u.uid));
  const profiles = new Map(
    (
      await db
        .collection('users')
        .select(...fields)
        .get()
    ).docs
      .filter((d) => ids.has(d.id))
      .map((d) => [d.id, d]),
  );
  return { people, ids, profiles };
}

/** Each person's streak day ("2026-12-20"): the last day they logged anything. */
async function lastLoggedDays(ids: Set<string>, since = ''): Promise<Map<string, string>> {
  const docs = (
    await db
      .collectionGroup('private')
      .where('lastLoggedOn', '>=', since)
      .select('lastLoggedOn')
      .get()
  ).docs;
  const days = new Map<string, string>();
  for (const d of docs) {
    const uid = d.ref.parent.parent?.id ?? '';
    if (d.id === 'streak' && ids.has(uid)) days.set(uid, String(d.get('lastLoggedOn')));
  }
  return days;
}

/** The `adminStats` documents of these days (missing days are empty). */
async function statsFor(days: string[]): Promise<FirebaseFirestore.DocumentData[]> {
  const docs = await db.getAll(...days.map((d) => db.doc(`adminStats/${d}`)));
  return docs.map((d) => d.data() ?? {});
}

/** Adds up `{ kind: count }` maps of several days. */
function sumMaps(maps: unknown[]): { name: string; count: number }[] {
  const total = new Map<string, number>();
  for (const map of maps) {
    for (const [name, count] of Object.entries((map as Record<string, number>) ?? {})) {
      total.set(name, (total.get(name) ?? 0) + (Number(count) || 0));
    }
  }
  return [...total]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

const total = (list: { count: number }[]) => list.reduce((sum, item) => sum + item.count, 0);

/** Each scheduled job's last run (from `trackJob`) and whether it's on time. */
async function jobHealth(nowMs: number) {
  const runs = await db.getAll(...JOBS.map((job) => db.doc(`adminJobs/${job.name}`)));
  return JOBS.map((job, i) => {
    const data = runs[i].data();
    const at = data?.lastRunAt as Timestamp | undefined;
    const run: JobRun | null = at
      ? { lastRunMs: at.toMillis(), lastOk: data?.lastOk === true }
      : null;
    return {
      name: job.name,
      label: job.label,
      schedule: job.schedule,
      status: jobStatus(job, run, nowMs),
      lastRunAt: at?.toDate().toISOString() ?? null,
    };
  });
}

/** Coach's daily cost alert, set by the owner on the Team page. */
async function coachCostLimit(): Promise<number> {
  const value = (await db.doc('adminSettings/alerts').get()).get('coachCostLimit');
  return typeof value === 'number' ? value : DEFAULT_COACH_COST_LIMIT;
}

/** The admins who get the daily summary and alerts, with their login email. */
async function adminRecipients(): Promise<string[]> {
  const docs = (await db.collection('admins').get()).docs;
  const emails = await Promise.all(
    docs.map(async (d) => {
      const admin = asAdmin(d.data());
      if (!admin || !wantsAdminEmails(admin)) return null;
      const user = await getAuth()
        .getUser(d.id)
        .catch(() => null);
      return user && !user.disabled && user.email ? user.email : null;
    }),
  );
  return emails.filter((e): e is string => e !== null);
}

/** Sends one admin email to each recipient; a failure for one doesn't stop the others. */
async function sendToAdmins(email: Email, kind: string): Promise<number> {
  let sent = 0;
  for (const to of await adminRecipients()) {
    try {
      await sendEmail(SENDERS.info, to, email, kind);
      sent += 1;
    } catch (error) {
      logger.error('admin email failed', { kind, code: (error as { code?: string }).code });
    }
  }
  return sent;
}

/**
 * Who is signed in to the dashboard: role, whether this login used the authenticator app,
 * whether they set one up, and whether their email is confirmed (needed to set one up).
 * With `login: true` (right after logging in), the login is written to `adminLogins`.
 */
export const adminMe = onCall(async (request) => {
  const me = await requireAdmin(request.auth, { twoStep: false });
  const user = await getAuth().getUser(me.uid);
  if (request.data?.login === true && me.twoStep) {
    await db.collection('adminLogins').add({
      at: FieldValue.serverTimestamp(),
      uid: me.uid,
      email: me.email,
      browser: browserName(request.rawRequest.headers['user-agent']),
    });
  }
  return {
    email: me.email,
    role: me.admin.role,
    twoStep: me.twoStep,
    enrolled: (user.multiFactor?.enrolledFactors.length ?? 0) > 0,
    emailConfirmed: user.emailVerified,
  };
});

/** Overview: people, households, languages, phones, activity, emails and job health. Counts only. */
export const adminOverview = onCall({ timeoutSeconds: 120 }, async (request) => {
  await requireAdmin(request.auth);
  const now = Date.now();
  const { people, ids, profiles } = await customers([
    'onboardedAt',
    'language',
    'phoneLanguage',
    'device',
  ]);
  const days = lastDays(now, 30);

  const households = (await db.collection('households').select('audience', 'memberIds').get()).docs;
  const phones = new Map<string, string>();
  for (const doc of (await db.collectionGroup('pushTokens').select('platform').get()).docs) {
    const uid = doc.ref.parent.parent?.id;
    if (!uid || !ids.has(uid)) continue;
    phones.set(uid, doc.get('platform') === 'ios' ? 'iPhone' : 'Android');
  }
  const weekAgo = statsDay(now - 6 * 24 * 60 * 60 * 1000);
  const active = (await lastLoggedDays(ids, weekAgo)).size;
  const stats = await statsFor(days);
  const [backup, newFeedback] = await Promise.all([backupStatus(), countNewFeedback()]);
  const adminHashes = new Set([...(await adminIds())].map(activityId));

  return {
    people: people.length,
    signups: countByDay(
      people.map((u) => Date.parse(u.metadata.creationTime)),
      days,
    ),
    waitingEmail: people.filter(
      (u) => !u.emailVerified && u.providerData.some((p) => p.providerId === 'password'),
    ).length,
    onboarded: people.filter((u) => profiles.get(u.uid)?.get('onboardedAt')).length,
    activeThisWeek: active,
    logins: tally(people.flatMap((u) => loginMethods(u.providerData.map((p) => p.providerId)))),
    languages: tally(
      people.map((u) => {
        const profile = profiles.get(u.uid);
        const lang = profile?.get('language') ?? profile?.get('phoneLanguage');
        return lang === 'fr' ? 'French' : lang === 'en' ? 'English' : 'Not known yet';
      }),
    ),
    phones: tally([...phones.values()]),
    appVersions: tally(
      people.map((u) => {
        const device = deviceLabel(profiles.get(u.uid)?.get('device'));
        return device ? `Version ${device.app}` : 'Not known yet';
      }),
    ),
    households: tally(
      households.map((h) =>
        h.get('audience') === 'couple'
          ? 'Couple'
          : h.get('audience') === 'solo'
            ? 'Just me'
            : 'Older (family or no type)',
      ),
    ),
    sharedHouseholds: households.filter((h) => (h.get('memberIds') ?? []).length >= 2).length,
    emailsSent: sumMaps(stats.map((s) => s.emailSent)),
    emailsFailed: sumMaps(stats.map((s) => s.emailFailed)),
    unsubscribed: sumMaps(stats.map((s) => s.unsubscribed)),
    health: await jobHealth(now),
    backup,
    serverErrors: sumMaps(stats.slice(-7).map((s) => s.errors)),
    bounced: stats.reduce((sum, s) => sum + (Number(s.bounced) || 0), 0),
    complained: stats.reduce((sum, s) => sum + (Number(s.complained) || 0), 0),
    blocked: sumMaps(stats.map((s) => s.emailBlocked)),
    paused: sumMaps(stats.map((s) => s.emailPaused)),
    newFeedback,
    // Counted from Dec 26, 2026: entries logged and people who logged each day, app crashes.
    activity: days.map((day, i) => ({
      day,
      entries: Number(stats[i].entries) || 0,
      people: countLoggers(stats[i].loggers, adminHashes),
    })),
    crashesPerDay: days.map((day, i) => ({
      day,
      count: total(sumMaps([stats[i].crashes])),
    })),
    crashes: sumMaps(stats.map((s) => s.crashes)),
  };
});

/** Where people drop off: sign-up to still logging, overall and by sign-up week. Counts only. */
export const adminFunnel = onCall({ timeoutSeconds: 120 }, async (request) => {
  await requireAdmin(request.auth);
  const now = Date.now();
  const { people, ids, profiles } = await customers(['onboardedAt']);
  const logged = await lastLoggedDays(ids);
  return funnel(
    people.map((u) => ({
      createdMs: Date.parse(u.metadata.creationTime),
      // Apple and Google logins come confirmed; only email-and-password accounts wait.
      confirmed: u.emailVerified || !u.providerData.some((p) => p.providerId === 'password'),
      onboarded: !!profiles.get(u.uid)?.get('onboardedAt'),
      lastLoggedOn: logged.get(u.uid) ?? null,
    })),
    now,
  );
});

/** Coach: questions and cost per day, by model, and how many people use it. Never any text. */
export const adminCoach = onCall({ timeoutSeconds: 120 }, async (request) => {
  await requireAdmin(request.auth);
  const now = Date.now();
  const days = lastDays(now, 30);
  const stats = await statsFor(days);
  const admins = await adminIds();
  const perDay = days.map((day, i) => {
    const coach = (stats[i].coach ?? {}) as {
      questions?: number;
      failures?: number;
      retries?: number;
      models?: Record<string, Partial<ModelTokens>>;
    };
    const models = coach.models ?? {};
    return {
      day,
      questions: coach.questions ?? 0,
      failures: coach.failures ?? 0,
      retries: coach.retries ?? 0,
      cost: coachCost(models),
      byModel: Object.fromEntries(
        Object.entries(models).map(([m, t]) => [modelName(m), t.questions ?? 0]),
      ),
    };
  });
  const agreed = new Set(
    (await db.collection('users').where('coachConsentAt', '!=', null).select().get()).docs
      .map((d) => d.id)
      .filter((id) => !admins.has(id)),
  );
  const coachDocs = (await db.collection('coach').select('dayKey', 'dayCount').get()).docs.filter(
    (d) => !admins.has(d.id),
  );
  const yesterday = statsDay(now - 24 * 60 * 60 * 1000);
  return {
    perDay,
    questions: perDay.reduce((sum, d) => sum + d.questions, 0),
    failures: perDay.reduce((sum, d) => sum + d.failures, 0),
    cost: Math.round(perDay.reduce((sum, d) => sum + d.cost, 0) * 10000) / 10000,
    agreed: agreed.size,
    askedEver: coachDocs.length,
    stopped: coachDocs.filter((d) => !agreed.has(d.id)).length,
    atDailyLimit: coachDocs.filter(
      (d) =>
        String(d.get('dayKey') ?? '') >= yesterday &&
        Number(d.get('dayCount')) >= COACH_DAILY_LIMIT,
    ).length,
    dailyLimit: COACH_DAILY_LIMIT,
  };
});

/** Support: one person's account facts, by email. Never their money or their household's. */
/**
 * Support's "All people": everyone but the admins, newest first, with account status only
 * (confirmed, onboarded, paused, MonthFin Pro, language). Never budgets or money.
 */
export const adminListUsers = onCall(async (request) => {
  await requireAdmin(request.auth);
  const { people, profiles } = await customers(['onboardedAt', 'language', 'phoneLanguage']);
  const plans = new Map(
    (
      await db.collection('subscriptions').select('plan', 'expiresOn', 'sandbox', 'trial').get()
    ).docs.map((d) => [d.id, d.data()]),
  );
  const today = new Date().toISOString().slice(0, 10);
  const users = people
    .map((u) => userRow(u, profiles.get(u.uid)?.data(), plans.get(u.uid), today))
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  return { users };
});

/**
 * The app tells us it showed "Something went wrong" (its ErrorBoundary): one count per phone
 * and app version a day (`adminStats/{day}.crashes`). Nothing else: no error text, no who.
 * Anyone may call it (a crash can happen before logging in); odd values are ignored.
 */
export const appCrashed = onCall(async (request) => {
  const d = (request.data ?? {}) as { platform?: unknown; app?: unknown };
  const key = crashKey(d.platform, d.app);
  if (key) await bumpStats({ crashes: { [key]: FieldValue.increment(1) } });
  return { ok: true };
});

/**
 * Daily activity for Overview: every new entry adds to the day's count, and the person who
 * logged it to the day's list as a short hash (counted, never shown).
 */
export const countActivity = onDocumentCreated(
  'households/{hid}/entries/{entryId}',
  async (event) => {
    // Interest MonthFin adds by itself at a month's end (id "interest-…") isn't someone logging.
    if (event.params.entryId.startsWith('interest-')) return;
    const memberId = event.data?.get('memberId');
    await bumpStats({
      entries: FieldValue.increment(1),
      ...(typeof memberId === 'string' && memberId
        ? { loggers: FieldValue.arrayUnion(activityId(memberId)) }
        : {}),
    });
  },
);

/** New feedback from the app: an email to the admins right away (the kind, never the text). */
export const feedbackAlert = onDocumentCreated(
  { document: 'feedback/{id}', secrets: [resendKey] },
  async (event) => {
    const kind = String(event.data?.get('kind') ?? 'other');
    const sent = await sendToAdmins(
      adminFeedbackEmail(kind, await countNewFeedback(), new Date().getFullYear()),
      'admin-feedback',
    );
    logger.info('feedbackAlert', { sent });
  },
);

/**
 * Team: give someone dashboard access, change their role, or take it away (owner only).
 * Someone without a MonthFin login gets one, with a "Reset your password" email to pick a
 * password; they set up the authenticator app at their first login. The owner can't change
 * their own access, and the last owner stays. Logged.
 */
export const adminSetAdmin = onCall({ secrets: [resendKey] }, async (request) => {
  const me = await requireAdmin(request.auth);
  if (me.admin.role !== 'owner') {
    throw new HttpsError('permission-denied', 'Only the owner can change who has access.');
  }
  const email = searchEmail(request.data?.email);
  const role = request.data?.role;
  if (!email) throw new HttpsError('invalid-argument', 'Type a whole email address.');
  if (role !== 'owner' && role !== 'support' && role !== 'remove') {
    throw new HttpsError('invalid-argument', 'Pick Support, Owner or Remove.');
  }
  let user = await getAuth()
    .getUserByEmail(email)
    .catch(() => null);
  if (user?.uid === me.uid) {
    throw new HttpsError('failed-precondition', 'You can’t change your own access.');
  }
  let result: string;
  if (role === 'remove') {
    if (!user || !(await db.doc(`admins/${user.uid}`).get()).exists) {
      throw new HttpsError('not-found', 'That email has no access.');
    }
    await db.doc(`admins/${user.uid}`).delete();
    // Logged out of the dashboard within the hour.
    await getAuth().revokeRefreshTokens(user.uid);
    result = 'access removed';
  } else {
    let created = false;
    if (!user) {
      user = await getAuth().createUser({ email, emailVerified: false });
      created = true;
    }
    const ref = db.doc(`admins/${user.uid}`);
    const before = asAdmin((await ref.get()).data());
    await ref.set({ role }, { merge: true });
    if (created) await sendResetTo(email, 'en');
    result = created
      ? `added as ${role}, password email sent`
      : before
        ? `role changed to ${role}`
        : `added as ${role}`;
  }
  await db.collection('adminLog').add({
    at: FieldValue.serverTimestamp(),
    by: me.uid,
    byEmail: me.email,
    action: 'access',
    uid: user?.uid ?? '',
    email,
    result,
  });
  return { result };
});

export const adminFindUser = onCall(async (request) => {
  await requireAdmin(request.auth);
  const email = searchEmail(request.data?.email);
  if (!email) throw new HttpsError('invalid-argument', 'Type a whole email address.');
  const user = await getAuth()
    .getUserByEmail(email)
    .catch(() => null);
  if (!user) return { found: false };
  const uid = user.uid;
  const [profile, subscription, coach, lock, admin] = await Promise.all([
    db.doc(`users/${uid}`).get(),
    db.doc(`subscriptions/${uid}`).get(),
    db.doc(`coach/${uid}`).get(),
    db.doc(`joinAttempts/${uid}`).get(),
    db.doc(`admins/${uid}`).get(),
  ]);
  const hid = profile.get('householdId');
  const household = typeof hid === 'string' ? await db.doc(`households/${hid}`).get() : null;
  const language = profile.get('language') ?? profile.get('phoneLanguage');
  const blockSnap = user.email
    ? await db.doc(`emailBlocks/${emailBlockKey(user.email)}`).get()
    : null;
  const history = user.email
    ? await db.doc(`emailHistory/${emailBlockKey(user.email)}`).get()
    : null;
  return {
    found: true,
    uid,
    email: user.email ?? email,
    emailConfirmed: user.emailVerified,
    logins: loginMethods(user.providerData.map((p) => p.providerId)),
    createdAt: user.metadata.creationTime,
    lastLogin: user.metadata.lastSignInTime ?? null,
    disabled: user.disabled,
    isAdmin: admin.exists,
    onboarded: !!profile.get('onboardedAt'),
    language: language === 'fr' ? 'French' : language === 'en' ? 'English' : 'Not known yet',
    device: deviceLabel(profile.get('device')),
    household: household?.exists
      ? {
          type:
            household.get('audience') === 'couple'
              ? 'Couple'
              : household.get('audience') === 'solo'
                ? 'Just me'
                : 'Older (family or no type)',
          people: (household.get('memberIds') ?? []).length,
          isOwner: household.get('ownerId') === uid,
        }
      : null,
    removedFromHousehold: !!profile.get('removedFrom'),
    plan: subscription.exists
      ? {
          plan: subscription.get('plan'),
          billing: subscription.get('billing'),
          expiresOn: subscription.get('expiresOn'),
          willRenew: subscription.get('willRenew') === true,
          given: subscription.get('given') === true,
          trial: subscription.get('trial') === true,
          sandbox: subscription.get('sandbox') === true,
        }
      : null,
    // Their last emails: kind, time and what happened (never the text). Kept from Dec 26, 2026.
    emails: emailNotes(history?.get('recent')).map((n) => ({
      kind: n.kind,
      at: new Date(n.at).toISOString(),
      result: n.result,
    })),
    coach: {
      agreed: !!profile.get('coachConsentAt'),
      freeUsed: coach.get('freeUsed') ?? 0,
      freeMonth: coach.get('freeMonth') ?? null,
      today: coach.get('dayKey') ?? null,
      todayCount: coach.get('dayCount') ?? 0,
    },
    joinLocked: Number(lock.get('lockedUntilMs') ?? 0) > Date.now(),
    emailBlock: blockSnap?.exists
      ? {
          reason: blockSnap.get('reason') === 'complained' ? 'complained' : 'bounced',
          at: (blockSnap.get('at') as Timestamp | undefined)?.toDate().toISOString() ?? null,
        }
      : null,
    feedback: (await db.collection('feedback').where('uid', '==', uid).count().get()).data().count,
  };
});

/**
 * Actions on one account, each logged in `adminLog`. Support: resend the confirm email, send a
 * password reset, clear an invite-code lock. Owner only: pause the account (it can't log in, and
 * is logged out within the hour) or turn it back on, delete it (typing the person's email again
 * to confirm), and reset another admin's two-step login. Never pauses or deletes an admin.
 */
export const adminAction = onCall({ secrets: [resendKey] }, async (request) => {
  const me = await requireAdmin(request.auth);
  const action = request.data?.action;
  const uid = String(request.data?.uid ?? '');
  if (!isAdminAction(action) || !/^[A-Za-z0-9]{1,128}$/.test(uid)) {
    throw new HttpsError('invalid-argument', 'Unknown action.');
  }
  if (!canDo(me.admin.role, action)) {
    throw new HttpsError('permission-denied', 'Only the owner can do this.');
  }
  const user = await getAuth()
    .getUser(uid)
    .catch(() => null);
  if (!user) throw new HttpsError('not-found', 'This account no longer exists.');
  const lang = await langFor(uid);
  const isAdmin = (await db.doc(`admins/${uid}`).get()).exists;

  let result: string;
  if (action === 'sendVerify') {
    result = (await sendVerifyTo(uid, lang)) ? 'sent' : 'already confirmed';
  } else if (action === 'sendReset') {
    result = user.email ? await sendResetTo(user.email, lang) : 'no-account';
  } else if (action === 'clearJoinLock') {
    await db.doc(`joinAttempts/${uid}`).delete();
    result = 'cleared';
  } else if (action === 'clearEmailBlock') {
    if (user.email) await db.doc(`emailBlocks/${emailBlockKey(user.email)}`).delete();
    result = 'email block cleared';
  } else if (action === 'resetTwoStep') {
    if (!isAdmin) throw new HttpsError('failed-precondition', 'Only for admin logins.');
    if (uid === me.uid) {
      throw new HttpsError('failed-precondition', 'Ask another owner, or reset it in Firebase.');
    }
    await getAuth().updateUser(uid, { multiFactor: { enrolledFactors: null } });
    await getAuth().revokeRefreshTokens(uid);
    result = 'two-step reset';
  } else {
    if (isAdmin) {
      throw new HttpsError('failed-precondition', 'Admin accounts are changed in Firebase.');
    }
    if (action === 'resetCoachFree') {
      // Their free Coach questions come back now (MonthFin Pro's own day is left as it is).
      await db.doc(`coach/${uid}`).set({ freeUsed: 0 }, { merge: true });
      result = 'free questions back';
    } else if (action === 'signOutEverywhere') {
      // Every phone has to log in again within the hour; the account stays on.
      await getAuth().revokeRefreshTokens(uid);
      result = 'logged out everywhere';
    } else if (action === 'givePro') {
      const asked = request.data?.plan;
      const plan = asked === 'couple' || asked === 'basic' ? asked : 'single';
      const months = Number(request.data?.months);
      if (!(GIFT_MONTHS as readonly number[]).includes(months)) {
        throw new HttpsError('invalid-argument', 'Pick 1, 3, 6 or 12 months.');
      }
      const current = asSubscription((await db.doc(`subscriptions/${uid}`).get()).data());
      // A store test purchase (TestFlight) is no money, so a plan can be given over it.
      if (current && !current.given && !current.sandbox && current.expiresOn >= utcToday()) {
        throw new HttpsError(
          'failed-precondition',
          'They already have a plan or a free trial from the store.',
        );
      }
      const gift = giftPlan(plan, months, utcToday());
      await saveOwnPlan(uid, gift);
      // Tell them (confirmed addresses only); a failed email doesn't undo the gift.
      await emailPerson(
        uid,
        (name, lang) => planGivenEmail(name, plan, gift.expiresOn, new Date().getFullYear(), lang),
        'plan-given',
      );
      result = `gave ${plan === 'couple' ? 'Pro Couple' : plan === 'basic' ? 'Essential' : 'Pro Single'} until ${gift.expiresOn}`;
    } else if (action === 'takeBackPro') {
      const current = asSubscription((await db.doc(`subscriptions/${uid}`).get()).data());
      if (!current?.given) {
        throw new HttpsError('failed-precondition', 'Only a plan the team gave can be taken back.');
      }
      await saveOwnPlan(uid, null);
      // A given Couple plan also gave the partner Pro: that ends now too.
      const hid = (await db.doc(`users/${uid}`).get()).get('householdId');
      if (current.plan === 'couple' && typeof hid === 'string' && hid) {
        const householdRef = db.doc(`households/${hid}`);
        const couple = asCouple((await householdRef.get()).get('couple'));
        if (couple?.ownerId === uid) await householdRef.update({ couple: FieldValue.delete() });
      }
      await emailPerson(
        uid,
        (name, lang) => giftEndedEmail(name, current.plan, new Date().getFullYear(), lang),
        'gift-ended',
      );
      result = 'took back given Pro';
    } else if (action === 'disable') {
      await getAuth().updateUser(uid, { disabled: true });
      // Logs them out: their app can't get a new login token.
      await getAuth().revokeRefreshTokens(uid);
      result = 'paused';
    } else if (action === 'enable') {
      await getAuth().updateUser(uid, { disabled: false });
      result = 'turned back on';
    } else {
      if (searchEmail(request.data?.confirmEmail) !== (user.email ?? '').toLowerCase()) {
        throw new HttpsError('invalid-argument', 'Type their email exactly to confirm.');
      }
      await deleteEverythingOf(uid, lang);
      result = 'deleted';
    }
  }
  await db.collection('adminLog').add({
    at: FieldValue.serverTimestamp(),
    by: me.uid,
    byEmail: me.email,
    action,
    uid,
    email: user.email ?? '',
    result,
  });
  return { result };
});

/**
 * The team (from `admins`, changed only in Firebase) with whether each set up two-step login,
 * the last 50 actions, the last 30 dashboard logins, and the email settings.
 */
export const adminTeam = onCall(async (request) => {
  const me = await requireAdmin(request.auth);
  const admins = (await db.collection('admins').get()).docs;
  const team = await Promise.all(
    admins.map(async (d) => {
      const user = await getAuth()
        .getUser(d.id)
        .catch(() => null);
      return {
        uid: d.id,
        email: user?.email ?? '(no login)',
        role: (asAdmin(d.data())?.role ?? 'none') as AdminRole | 'none',
        twoStep: (user?.multiFactor?.enrolledFactors.length ?? 0) > 0,
        lastLogin: user?.metadata.lastSignInTime ?? null,
      };
    }),
  );
  const log = (await db.collection('adminLog').orderBy('at', 'desc').limit(50).get()).docs.map(
    (d) => ({
      at: (d.get('at') as Timestamp | undefined)?.toDate().toISOString() ?? null,
      byEmail: d.get('byEmail') ?? '',
      action: d.get('action') ?? '',
      email: d.get('email') ?? '',
      result: d.get('result') ?? '',
    }),
  );
  const logins = (
    await db.collection('adminLogins').orderBy('at', 'desc').limit(30).get()
  ).docs.map((d) => ({
    at: (d.get('at') as Timestamp | undefined)?.toDate().toISOString() ?? null,
    email: d.get('email') ?? '',
    browser: d.get('browser') ?? '',
  }));
  return {
    team,
    log,
    logins,
    settings: { digest: wantsAdminEmails(me.admin), coachCostLimit: await coachCostLimit() },
  };
});

/**
 * Email settings from the Team page: the daily summary and alerts for me (on or off), and
 * Coach's daily cost alert in dollars (owner only, 0 turns it off). Cost changes are logged.
 */
export const adminSaveSettings = onCall(async (request) => {
  const me = await requireAdmin(request.auth);
  const digest = request.data?.digest;
  const limit = request.data?.coachCostLimit;
  if (typeof digest === 'boolean') {
    await db.doc(`admins/${me.uid}`).set({ digest }, { merge: true });
  }
  if (limit !== undefined) {
    if (me.admin.role !== 'owner') {
      throw new HttpsError('permission-denied', 'Only the owner can do this.');
    }
    if (typeof limit !== 'number' || !Number.isFinite(limit) || limit < 0 || limit > 1000) {
      throw new HttpsError('invalid-argument', 'Type an amount from $0 to $1,000.');
    }
    const dollars = Math.round(limit * 100) / 100;
    await db.doc('adminSettings/alerts').set({ coachCostLimit: dollars }, { merge: true });
    await db.collection('adminLog').add({
      at: FieldValue.serverTimestamp(),
      by: me.uid,
      byEmail: me.email,
      action: 'costLimit',
      uid: '',
      email: '',
      result: dollars === 0 ? 'off' : `$${dollars}`,
    });
  }
  return { ok: true };
});

/**
 * Every hour: anything wrong today (Coach's cost over the limit, many Coach or email failures,
 * a scheduled job that failed or is late) is emailed to the admins right away, each alert at
 * most once a UTC day (`adminStats/{day}.alertsSent`). Counts only.
 */
export const adminAlerts = onSchedule(
  { schedule: 'every 1 hours', secrets: [resendKey] },
  trackJob('adminAlerts', async () => {
    const now = Date.now();
    const today = statsDay(now);
    const [stats] = await statsFor([today]);
    const coach = (stats.coach ?? {}) as {
      questions?: number;
      failures?: number;
      models?: Record<string, Partial<ModelTokens>>;
    };
    const health = await jobHealth(now);
    const backup = await backupStatus();
    const alerts = alertsFor({
      coachCost: coachCost(coach.models ?? {}),
      coachCostLimit: await coachCostLimit(),
      coachQuestions: coach.questions ?? 0,
      coachFailures: coach.failures ?? 0,
      emailsSent: total(sumMaps([stats.emailSent])),
      emailsFailed: total(sumMaps([stats.emailFailed])),
      // Its own run is the one going on now.
      jobs: health.filter((job) => job.name !== 'adminAlerts'),
      serverErrors: sumMaps([stats.errors]),
      crashes: sumMaps([stats.crashes]),
      backupsOn: backup?.on ?? false,
      backupAgeHours: backup?.lastAt ? (now - Date.parse(backup.lastAt)) / 3_600_000 : null,
    });
    const sentBefore = (stats.alertsSent ?? {}) as Record<string, string>;
    const fresh = alerts.filter((alert) => !(alert.key in sentBefore));
    if (fresh.length === 0) return;
    // Marked first, so a retry of this run never sends twice.
    await db
      .doc(`adminStats/${today}`)
      .set(
        { alertsSent: Object.fromEntries(fresh.map((alert) => [alert.key, alert.text])) },
        { merge: true },
      );
    const sent = await sendToAdmins(
      adminAlertEmail(
        fresh.map((alert) => alert.text),
        new Date(now).getFullYear(),
      ),
      'admin-alert',
    );
    logger.info('adminAlerts', { alerts: fresh.length, sent });
  }),
);

/** Every morning (Chicago time): yesterday (UTC) in numbers, emailed to the admins. */
export const adminDigest = onSchedule(
  { schedule: 'every day 08:00', timeZone: 'America/Chicago', secrets: [resendKey] },
  trackJob('adminDigest', async () => {
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    const yesterday = statsDay(now - day);
    const [stats] = await statsFor([yesterday]);
    const { people, ids, profiles } = await customers(['onboardedAt']);
    const onYesterday = (ms: number | undefined) => ms !== undefined && statsDay(ms) === yesterday;
    const coach = (stats.coach ?? {}) as {
      questions?: number;
      failures?: number;
      models?: Record<string, Partial<ModelTokens>>;
    };
    const health = await jobHealth(now);
    const problems = [
      ...Object.values((stats.alertsSent ?? {}) as Record<string, string>),
      ...health
        .filter((job) => job.status === 'late' || job.status === 'failed')
        .map((job) =>
          job.status === 'failed'
            ? `${job.label}: the last run failed.`
            : `${job.label}: hasn't run on time.`,
        ),
    ];
    const sent = await sendToAdmins(
      adminDigestEmail(
        {
          dayLabel: new Date(`${yesterday}T12:00:00Z`).toLocaleDateString('en-US', {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
            timeZone: 'UTC',
          }),
          newPeople: people.filter((u) => onYesterday(Date.parse(u.metadata.creationTime))).length,
          people: people.length,
          onboarded: people.filter((u) =>
            onYesterday(
              (profiles.get(u.uid)?.get('onboardedAt') as Timestamp | undefined)?.toMillis(),
            ),
          ).length,
          active: (await lastLoggedDays(ids, statsDay(now - 7 * day))).size,
          coachQuestions: coach.questions ?? 0,
          coachCost: coachCost(coach.models ?? {}),
          coachFailures: coach.failures ?? 0,
          emailsSent: total(sumMaps([stats.emailSent])),
          emailsFailed: total(sumMaps([stats.emailFailed])),
          unsubscribed: total(sumMaps([stats.unsubscribed])),
          serverErrors: total(sumMaps([stats.errors])),
          bounced: Number(stats.bounced) || 0,
          complained: Number(stats.complained) || 0,
          newFeedback: await countNewFeedback(),
          problems: [...new Set(problems)],
        },
        new Date(now).getFullYear(),
      ),
      'admin-digest',
    );
    logger.info('adminDigest', { sent });
  }),
);

// ---------- Backups, feedback, app settings, bounces ----------

/**
 * Firestore's own daily backups: whether the schedule is on, and when the newest finished
 * backup was taken. Null when it can't be checked (the dashboard says so).
 */
async function backupStatus(): Promise<{ on: boolean; lastAt: string | null } | null> {
  try {
    const project = process.env.GCLOUD_PROJECT ?? 'monthfin';
    const { access_token: token } = await applicationDefault().getAccessToken();
    const get = async (path: string) => {
      const response = await fetch(
        `https://firestore.googleapis.com/v1/projects/${project}/${path}`,
        {
          headers: { authorization: `Bearer ${token}` },
        },
      );
      if (!response.ok) throw new Error(`backups ${response.status}`);
      return (await response.json()) as Record<string, unknown>;
    };
    const schedules = (await get('databases/(default)/backupSchedules')).backupSchedules;
    const backups = ((await get('locations/-/backups')).backups ?? []) as {
      snapshotTime?: string;
      state?: string;
      database?: string;
    }[];
    const ready = backups
      .filter((b) => b.state === 'READY' && b.database?.endsWith('/databases/(default)'))
      .map((b) => b.snapshotTime ?? '')
      .filter(Boolean)
      .sort();
    return { on: Array.isArray(schedules) && schedules.length > 0, lastAt: ready.at(-1) ?? null };
  } catch (error) {
    logger.warn('backupStatus failed', { message: (error as Error).message });
    return null;
  }
}

async function countNewFeedback(): Promise<number> {
  return (await db.collection('feedback').where('status', '==', 'new').count().get()).data().count;
}

/**
 * Inbox: what people sent from the app (Profile, then Send feedback), newest first, with
 * their email (to reply), app version and phone. Only what they chose to write; never budgets.
 */
export const adminFeedback = onCall(async (request) => {
  await requireAdmin(request.auth);
  const show =
    request.data?.status === 'done' ? 'done' : request.data?.status === 'all' ? 'all' : 'new';
  const docs = (await db.collection('feedback').orderBy('createdAt', 'desc').limit(300).get()).docs
    .filter((d) => show === 'all' || d.get('status') === show)
    .slice(0, 100);
  const emails = new Map<string, string>();
  for (const uid of new Set(docs.map((d) => String(d.get('uid'))))) {
    const user = await getAuth()
      .getUser(uid)
      .catch(() => null);
    emails.set(uid, user?.email ?? '');
  }
  return {
    items: docs.map((d) => ({
      id: d.id,
      kind: d.get('kind') ?? 'other',
      text: d.get('text') ?? '',
      status: d.get('status') === 'done' ? 'done' : 'new',
      createdAt: (d.get('createdAt') as Timestamp | undefined)?.toDate().toISOString() ?? null,
      email: emails.get(String(d.get('uid'))) ?? '',
      language: d.get('language') === 'fr' ? 'French' : 'English',
      device: deviceLabel(d.get('device')),
      replies: (Array.isArray(d.get('replies')) ? (d.get('replies') as unknown[]) : []).map((r) => {
        const one = r as { text?: unknown; at?: Timestamp; byEmail?: unknown };
        return {
          text: String(one.text ?? ''),
          at: one.at?.toDate().toISOString() ?? null,
          byEmail: String(one.byEmail ?? ''),
        };
      }),
    })),
    newCount: await countNewFeedback(),
  };
});

/** The number of new Inbox messages, for the badge in the dashboard's side menu. */
export const adminInboxCount = onCall(async (request) => {
  await requireAdmin(request.auth);
  return { newCount: await countNewFeedback() };
});

/**
 * Answers a message from Inbox: emails the reply from info@ (in the person's language, their
 * message quoted), keeps the reply on the message and marks it done. Logged (not the text).
 */
export const adminReplyFeedback = onCall({ secrets: [resendKey] }, async (request) => {
  const me = await requireAdmin(request.auth);
  const id = String(request.data?.id ?? '');
  if (!/^[A-Za-z0-9]{1,64}$/.test(id)) throw new HttpsError('invalid-argument', 'Unknown message.');
  const reply = cleanReply(request.data?.text);
  if (!reply)
    throw new HttpsError('invalid-argument', 'Write your reply (up to 4,000 characters).');
  const ref = db.doc(`feedback/${id}`);
  const doc = await ref.get();
  if (!doc.exists) throw new HttpsError('not-found', 'This message no longer exists.');
  const uid = String(doc.get('uid'));
  const user = await getAuth()
    .getUser(uid)
    .catch(() => null);
  if (!user?.email) throw new HttpsError('not-found', 'This person’s account no longer exists.');
  const profile = (await db.doc(`users/${uid}`).get()).data();
  const lang: Lang = doc.get('language') === 'fr' ? 'fr' : 'en';
  const sentOn = (doc.get('createdAt') as Timestamp | undefined)
    ?.toDate()
    .toISOString()
    .slice(0, 10);
  const email = feedbackReplyEmail(
    {
      name: typeof profile?.name === 'string' ? profile.name : '',
      reply,
      original: String(doc.get('text') ?? ''),
      sentOn: sentOn ?? null,
    },
    new Date().getUTCFullYear(),
    lang,
  );
  try {
    await sendEmail(SENDERS.info, user.email, email, 'feedback-reply');
  } catch {
    throw new HttpsError('unavailable', 'The email couldn’t be sent. Try again in a minute.');
  }
  await ref.update({
    status: 'done',
    replies: FieldValue.arrayUnion({ text: reply, at: Timestamp.now(), byEmail: me.email }),
  });
  await db.collection('adminLog').add({
    at: FieldValue.serverTimestamp(),
    by: me.uid,
    byEmail: me.email,
    action: 'feedbackReply',
    uid,
    email: user.email,
    result: 'reply sent',
  });
  return { ok: true };
});

/** Marks one message done (or new again). Logged. */
export const adminFeedbackStatus = onCall(async (request) => {
  const me = await requireAdmin(request.auth);
  const id = String(request.data?.id ?? '');
  const status = request.data?.status === 'new' ? 'new' : 'done';
  if (!/^[A-Za-z0-9]{1,64}$/.test(id)) throw new HttpsError('invalid-argument', 'Unknown message.');
  const ref = db.doc(`feedback/${id}`);
  const doc = await ref.get();
  if (!doc.exists) throw new HttpsError('not-found', 'This message no longer exists.');
  await ref.update({ status });
  const user = await getAuth()
    .getUser(String(doc.get('uid')))
    .catch(() => null);
  await db.collection('adminLog').add({
    at: FieldValue.serverTimestamp(),
    by: me.uid,
    byEmail: me.email,
    action: 'feedback',
    uid: String(doc.get('uid')),
    email: user?.email ?? '',
    result: status === 'done' ? 'marked done' : 'marked new',
  });
  return { status };
});

/** The app settings every phone reads (`config/app`): minimum version and Home's notice. */
export const adminAppConfig = onCall(async (request) => {
  await requireAdmin(request.auth);
  const data = (await db.doc('config/app').get()).data() ?? {};
  const clean = cleanAppConfig({
    minVersion: data.minVersion ?? null,
    notice: data.notice ?? null,
  });
  const app = typeof clean === 'string' ? { minVersion: null, notice: null } : clean;
  return {
    ...app,
    coach: await coachSettings(),
    notesMax: COACH_NOTES_MAX,
    features: cleanFeatures(data.features),
    emails: await pausedEmailsFresh(),
    // Every Claude model Coach can use, with prices, for the model pickers.
    models: COACH_MODEL_LIST.map(({ id, name, input, output, cacheRead, thinking, note }) => ({
      id,
      name,
      input,
      output,
      cacheRead: cacheRead ?? input * 0.1,
      alwaysThinks: thinking === 'always',
      note,
    })),
  };
});

async function pausedEmailsFresh(): Promise<Record<PausableEmail, boolean>> {
  return cleanPausedEmails((await db.doc('adminSettings/emails').get()).get('paused'));
}

/**
 * Stops (or starts again) a kind of email for everyone (owner only), for an email that went
 * out wrong. Account emails (confirm, reset, password changed, account deleted) can't be paused.
 * Logged with what is paused.
 */
export const adminSaveEmails = onCall(async (request) => {
  const me = await requireAdmin(request.auth);
  if (me.admin.role !== 'owner') {
    throw new HttpsError('permission-denied', 'Only the owner can pause emails.');
  }
  const paused = cleanPausedEmails((request.data as { paused?: unknown } | null)?.paused);
  await db
    .doc('adminSettings/emails')
    .set({ paused, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  pausedCache = null;
  const off = PAUSABLE_EMAILS.filter((kind) => paused[kind]);
  await db.collection('adminLog').add({
    at: FieldValue.serverTimestamp(),
    by: me.uid,
    byEmail: me.email,
    action: 'emails',
    uid: '',
    email: '',
    result: off.length ? `paused: ${off.join(', ')}` : 'all emails on',
  });
  return { paused };
});

/**
 * Turns parts of the app on or off for everyone (owner only), for a feature that misbehaves
 * after a release. Phones follow within seconds. Logged with what is off.
 */
export const adminSaveFeatures = onCall(async (request) => {
  const me = await requireAdmin(request.auth);
  if (me.admin.role !== 'owner') {
    throw new HttpsError('permission-denied', 'Only the owner can turn parts of the app off.');
  }
  const features = cleanFeatures((request.data as { features?: unknown } | null)?.features);
  // Every key written, so a part turned back on is stored as true.
  await db
    .doc('config/app')
    .set({ features, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  const off = FEATURE_KEYS.filter((key) => !features[key]);
  await db.collection('adminLog').add({
    at: FieldValue.serverTimestamp(),
    by: me.uid,
    byEmail: me.email,
    action: 'features',
    uid: '',
    email: '',
    result: off.length ? `off: ${off.join(', ')}` : 'everything on',
  });
  return { features };
});

/**
 * Coach's switches (owner only): on or resting, a daily limit from 1 to 30, and notes Coach
 * reads with every question. Logged, without the notes' text.
 */
export const adminSaveCoach = onCall(async (request) => {
  const me = await requireAdmin(request.auth);
  if (me.admin.role !== 'owner') {
    throw new HttpsError('permission-denied', 'Only the owner can change Coach.');
  }
  const clean = cleanCoachSettings(request.data, COACH_NOTES_MAX);
  if (typeof clean === 'string') throw new HttpsError('invalid-argument', clean);
  await db.doc('config/app').set(
    {
      coach: {
        on: clean.on,
        dailyLimit: clean.dailyLimit,
        freeLimit: clean.freeLimit,
        freePeriod: clean.freePeriod,
        proLimit: clean.proLimit,
      },
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  // Notes and models stay on the server (phones never read them).
  await db.doc('adminSettings/coach').set({
    notes: clean.notes,
    freeModel: clean.freeModel,
    proModel: clean.proModel,
    updatedAt: FieldValue.serverTimestamp(),
  });
  await db.collection('adminLog').add({
    at: FieldValue.serverTimestamp(),
    by: me.uid,
    byEmail: me.email,
    action: 'coachSettings',
    uid: '',
    email: '',
    result: [
      clean.on ? 'Coach on' : 'Coach resting',
      `${clean.dailyLimit} a day`,
      `Essential ${clean.freeLimit} a ${clean.freePeriod}`,
      `Pro ${clean.proLimit} a month`,
      `free on ${modelName(clean.freeModel)}, Pro on ${modelName(clean.proModel)}`,
      clean.notes ? `notes (${clean.notes.length} characters)` : 'no notes',
    ].join(', '),
  });
  return clean;
});

/**
 * "Try a question" on the dashboard (owner only): asks Coach with the notes being written, on a
 * made-up household (never a real budget). Uses the free model; its tokens count in Coach's cost.
 */
export const adminTryCoach = onCall(
  { secrets: [anthropicKey], timeoutSeconds: 60 },
  async (request) => {
    const me = await requireAdmin(request.auth);
    if (me.admin.role !== 'owner') {
      throw new HttpsError('permission-denied', 'Only the owner can try Coach here.');
    }
    const d = (request.data ?? {}) as { notes?: unknown; question?: unknown; model?: unknown };
    const notes = typeof d.notes === 'string' ? d.notes.trim() : '';
    const question = typeof d.question === 'string' ? d.question.trim() : '';
    if (!question) throw new HttpsError('invalid-argument', 'Type a question.');
    if (question.length > 500)
      throw new HttpsError('invalid-argument', 'Questions can be up to 500 characters.');
    if (notes.length > COACH_NOTES_MAX) {
      throw new HttpsError(
        'invalid-argument',
        `Keep the notes under ${COACH_NOTES_MAX} characters.`,
      );
    }
    const client = new Anthropic({ apiKey: anthropicKey.value(), maxRetries: 2, timeout: 45_000 });
    // The model picked on the page (saved or not), else the free questions' model.
    const picked = coachModelInfo(d.model)?.id;
    const summary = sampleSummary();
    try {
      const live = await coachSettings();
      const limits = limitsBlock(
        { limit: live.freeLimit, period: live.freePeriod },
        live.dailyLimit,
        live.proLimit,
      );
      const model = picked ?? live.freeModel;
      const response = await askClaude(client, model, limits, notes, summary, [], question);
      await countCoachTokens(model, response.usage);
      const reply = response.stop_reason === 'end_turn' ? response.parsed_output : null;
      if (!reply) throw new HttpsError('unavailable', 'Coach couldn’t answer just now. Try again.');
      const chart = checkChart(reply.chart, summary, [question]);
      return {
        answer: reply.answer.trim(),
        chart,
        link: checkLink(reply.link, !!chart),
        summary,
        model: modelName(model),
      };
    } catch (error) {
      if (error instanceof HttpsError) throw error;
      const status = error instanceof Anthropic.APIError ? error.status : undefined;
      logger.warn('adminTryCoach: Claude API error', { status });
      // A model this account can't use (or that refuses these settings) says so plainly.
      throw new HttpsError(
        'unavailable',
        status === 400 || status === 404 || status === 403
          ? `This model didn’t take the question (error ${status}). Pick another one.`
          : 'Coach couldn’t answer just now. Try again.',
      );
    }
  },
);

/**
 * Saves the app settings. The minimum version is owner only: set too high, it would stop
 * everyone. Logged.
 */
export const adminSaveAppConfig = onCall(async (request) => {
  const me = await requireAdmin(request.auth);
  const clean = cleanAppConfig(request.data);
  if (typeof clean === 'string') throw new HttpsError('invalid-argument', clean);
  const before = (await db.doc('config/app').get()).data() ?? {};
  const beforeMin = typeof before.minVersion === 'string' ? before.minVersion : null;
  if (clean.minVersion !== beforeMin && me.admin.role !== 'owner') {
    throw new HttpsError('permission-denied', 'Only the owner can change the minimum version.');
  }
  // Merge: Coach's switches live in the same document.
  await db
    .doc('config/app')
    .set({ ...clean, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  await db.collection('adminLog').add({
    at: FieldValue.serverTimestamp(),
    by: me.uid,
    byEmail: me.email,
    action: 'appConfig',
    uid: '',
    email: '',
    result: [
      clean.minVersion ? `minimum ${clean.minVersion}` : 'no minimum',
      clean.notice ? 'notice on' : 'notice off',
    ].join(', '),
  });
  return clean;
});

// Resend's webhook signing secret (Resend dashboard -> Webhooks), for bounces and spam reports.
const resendWebhookSecret = defineSecret('RESEND_WEBHOOK_SECRET');

/**
 * Resend tells us when an email bounced for good or was marked as spam. The address is kept in
 * `emailBlocks/{hash}` (reason and date) and gets no more reminder emails; Support shows it and
 * can clear it. Only signed messages from Resend are read.
 */
export const resendWebhook = onRequest({ secrets: [resendWebhookSecret] }, async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).send('');
    return;
  }
  const header = (name: string) => String(req.get(name) ?? '');
  const body = req.rawBody?.toString('utf8') ?? '';
  const valid = webhookSignatureValid({
    secret: resendWebhookSecret.value(),
    id: header('svix-id'),
    timestamp: header('svix-timestamp'),
    signatures: header('svix-signature'),
    body,
    nowMs: Date.now(),
  });
  if (!valid) {
    logger.warn('resendWebhook: bad signature');
    res.status(401).send('');
    return;
  }
  let payload: unknown = null;
  try {
    payload = JSON.parse(body);
  } catch {
    payload = null;
  }
  const block = webhookBlock(payload);
  if (block) {
    for (const email of block.emails) {
      await db
        .doc(`emailBlocks/${emailBlockKey(email)}`)
        .set({ reason: block.reason, at: FieldValue.serverTimestamp() });
    }
    await bumpStats({ [block.reason]: FieldValue.increment(block.emails.length) });
    logger.info('resendWebhook', { reason: block.reason, count: block.emails.length });
  }
  res.status(200).send('');
});

// RevenueCat: the Authorization value typed in its webhook settings, and its secret API key
// (sk_...), used to read a person's subscriptions. Both set by Josue with functions:secrets:set.
const revenueCatWebhookSecret = defineSecret('REVENUECAT_WEBHOOK_SECRET');
const revenueCatApiKey = defineSecret('REVENUECAT_API_KEY');

/** Reads RevenueCat's subscriber record for a uid (GET /v1/subscribers). */
async function revenueCatSubscriber(uid: string): Promise<unknown> {
  const response = await fetch(
    `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(uid)}`,
    { headers: { Authorization: `Bearer ${revenueCatApiKey.value()}` } },
  );
  if (!response.ok) throw new Error(`revenuecat-${response.status}`);
  const body = (await response.json()) as { subscriber?: unknown };
  return body.subscriber ?? null;
}

/**
 * Keeps one person's MonthFin Pro record in step with the store: writes or deletes
 * `subscriptions/{uid}`, and for a household owner on Couple, the household's `couple` copy
 * (so the partner has Pro) and its type (couple). Skips ids that aren't MonthFin accounts.
 */
async function syncSubscription(uid: string): Promise<void> {
  const user = await db.doc(`users/${uid}`).get();
  if (!user.exists) return;
  const fromStore = subscriptionFromSubscriber(await revenueCatSubscriber(uid), Date.now());
  // A plan the team gave stays while it runs: RevenueCat doesn't know about it.
  const saved = asSubscription((await db.doc(`subscriptions/${uid}`).get()).data());
  await saveOwnPlan(uid, keepGiven(fromStore, saved, utcToday()), user);
}

/**
 * Writes (or deletes) `subscriptions/{uid}`, and for a household owner on Couple the
 * household's `couple` copy (so the partner has Pro) and its type (couple).
 */
async function saveOwnPlan(
  uid: string,
  own: OwnSubscription | null,
  profile?: FirebaseFirestore.DocumentSnapshot,
): Promise<void> {
  const ref = db.doc(`subscriptions/${uid}`);
  if (own) await ref.set(own);
  else await ref.delete();
  const user = profile ?? (await db.doc(`users/${uid}`).get());
  const hid = user.get('householdId');
  if (typeof hid !== 'string' || !hid) return;
  const householdRef = db.doc(`households/${hid}`);
  await db.runTransaction(async (tx) => {
    const household = await tx.get(householdRef);
    if (!household.exists) return;
    const copy = coupleCopy(uid, own, household.get('ownerId') === uid);
    if (!copy) return;
    const current = asCouple(household.get('couple'));
    const update: Record<string, unknown> = {};
    // Same last day: keep endNoticeFor, so the "plan ended" emails don't go twice.
    if (current?.ownerId !== copy.ownerId || current.expiresOn !== copy.expiresOn) {
      update.couple = copy;
    }
    if (household.get('audience') !== 'couple') update.audience = 'couple';
    if (Object.keys(update).length) tx.update(householdRef, update);
  });
}

/**
 * RevenueCat tells us about purchases, renewals, cancellations, expiries and transfers. We
 * don't trust the event's details: for each person it names, we read their record from
 * RevenueCat and save that. Only calls carrying our secret are read. A failure answers 500,
 * so RevenueCat tries again later. Logs keep the event type only.
 */
export const revenueCatWebhook = onRequest(
  { secrets: [revenueCatWebhookSecret, revenueCatApiKey] },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).send('');
      return;
    }
    if (
      !webhookAuthValid(String(req.get('authorization') ?? ''), revenueCatWebhookSecret.value())
    ) {
      logger.warn('revenueCatWebhook: bad authorization');
      res.status(401).send('');
      return;
    }
    const event = (req.body as { event?: Record<string, unknown> } | undefined)?.event;
    const type = typeof event?.type === 'string' ? event.type : 'unknown';
    try {
      for (const uid of eventUids(event)) await syncSubscription(uid);
      // Counted per day for the dashboard (store test purchases apart). Never who.
      const key = subscriptionEventKey(type);
      if (key) {
        const field = event?.environment === 'SANDBOX' ? 'subscriptionTests' : 'subscriptions';
        await bumpStats({ [field]: { [key]: FieldValue.increment(1) } });
      }
      logger.info('revenueCatWebhook', { type });
      res.status(200).send('');
    } catch (error) {
      logger.error('revenueCatWebhook failed', { type, message: (error as Error).message });
      await bumpStats({ errors: { revenueCatWebhook: FieldValue.increment(1) } });
      res.status(500).send('');
    }
  },
);

/** Subscriptions: MonthFin Pro plans and how they move. Counts only: never who, never budgets. */
export const adminSubscriptions = onCall(async (request) => {
  await requireAdmin(request.auth);
  const now = Date.now();
  const days = lastDays(now, 30);
  const stats = await statsFor(days);
  const admins = await adminIds();
  const rows = (await db.collection('subscriptions').get()).docs
    .filter((d) => !admins.has(d.id))
    .map((d) => {
      const own = asSubscription(d.data());
      return own ? { ...own, sandbox: d.get('sandbox') === true, given: own.given === true } : null;
    })
    .filter((row) => row !== null);
  const count = (day: FirebaseFirestore.DocumentData, field: string, key: string) =>
    Number((day[field] as Record<string, unknown> | undefined)?.[key] ?? 0) || 0;
  const perDay = days.map((day, i) => ({
    day,
    started: count(stats[i], 'subscriptions', 'INITIAL_PURCHASE'),
    renewed: count(stats[i], 'subscriptions', 'RENEWAL'),
    cancelled: count(stats[i], 'subscriptions', 'CANCELLATION'),
    ended: count(stats[i], 'subscriptions', 'EXPIRATION'),
    billingIssues: count(stats[i], 'subscriptions', 'BILLING_ISSUE'),
    tests: Object.values((stats[i].subscriptionTests ?? {}) as Record<string, number>).reduce(
      (sum, n) => sum + (Number(n) || 0),
      0,
    ),
  }));
  const sum = (key: keyof (typeof perDay)[number]) =>
    perDay.reduce((total, d) => total + (typeof d[key] === 'number' ? (d[key] as number) : 0), 0);
  return {
    overview: subscriptionOverview(rows, statsDay(now)),
    perDay,
    started: sum('started'),
    renewed: sum('renewed'),
    cancelled: sum('cancelled'),
    ended: sum('ended'),
    billingIssues: sum('billingIssues'),
  };
});
