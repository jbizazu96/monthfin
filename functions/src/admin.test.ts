import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  alertsFor,
  asAdmin,
  browserName,
  canDo,
  cleanAppConfig,
  coachCost,
  subscriptionEventKey,
  subscriptionOverview,
  type SubscriptionRow,
  countByDay,
  dayKey,
  deviceLabel,
  funnel,
  isAdminAction,
  isVersion,
  JOBS,
  jobStatus,
  lastDays,
  loginMethods,
  modelName,
  passedTwoStep,
  searchEmail,
  tally,
  userRow,
  wantsAdminEmails,
  weekStart,
} from './admin';

test('only documents with a known role are admins', () => {
  assert.deepEqual(asAdmin({ role: 'owner' }), { role: 'owner' });
  assert.deepEqual(asAdmin({ role: 'support', email: 'x' }), { role: 'support' });
  assert.equal(asAdmin({ role: 'admin' }), null);
  assert.equal(asAdmin({}), null);
  assert.equal(asAdmin(undefined), null);
});

test('support sends emails and clears locks; only the owner pauses, deletes or resets', () => {
  assert.ok(isAdminAction('sendReset'));
  assert.ok(isAdminAction('disable'));
  assert.ok(!isAdminAction('readBudget'));
  assert.ok(canDo('support', 'sendVerify'));
  assert.ok(canDo('support', 'clearJoinLock'));
  for (const action of ['deleteAccount', 'disable', 'enable', 'resetTwoStep'] as const) {
    assert.ok(!canDo('support', action), action);
    assert.ok(canDo('owner', action), action);
  }
});

test('admin emails: the owner unless turned off, support only when turned on', () => {
  assert.deepEqual(asAdmin({ role: 'owner', digest: false }), { role: 'owner', digest: false });
  assert.ok(wantsAdminEmails({ role: 'owner' }));
  assert.ok(!wantsAdminEmails({ role: 'owner', digest: false }));
  assert.ok(!wantsAdminEmails({ role: 'support' }));
  assert.ok(wantsAdminEmails({ role: 'support', digest: true }));
});

test('two-step: only a login with a second factor passes', () => {
  assert.ok(passedTwoStep({ firebase: { sign_in_second_factor: 'totp' } }));
  assert.ok(!passedTwoStep({ firebase: { sign_in_provider: 'password' } }));
  assert.ok(!passedTwoStep(undefined));
});

const job = (name: string) => JOBS.find((j) => j.name === name)!;
const at = (iso: string) => Date.parse(iso);

test('a job is late after 1.5 times its interval plus 15 minutes, and failed when it threw', () => {
  const payday = job('paydayEmails');
  const now = at('2026-12-23T12:00:00Z');
  assert.equal(jobStatus(payday, null, now), 'waiting');
  assert.equal(
    jobStatus(payday, { lastRunMs: at('2026-12-23T11:00:00Z'), lastOk: true }, now),
    'ok',
  );
  assert.equal(
    jobStatus(payday, { lastRunMs: at('2026-12-23T10:14:00Z'), lastOk: true }, now),
    'late',
  );
  assert.equal(jobStatus(payday, { lastRunMs: now, lastOk: false }, now), 'failed');
});

test('check-in emails are only watched on the 28th and 29th', () => {
  const checkin = job('checkinEmails');
  const lastMonth = { lastRunMs: at('2026-11-29T23:00:00Z'), lastOk: true };
  assert.equal(jobStatus(checkin, lastMonth, at('2026-12-23T12:00:00Z')), 'ok');
  assert.equal(jobStatus(checkin, null, at('2026-12-23T12:00:00Z')), 'waiting');
  // Early on the 28th, last month's run isn't held against it.
  assert.equal(jobStatus(checkin, lastMonth, at('2026-12-28T00:30:00Z')), 'ok');
  assert.equal(jobStatus(checkin, lastMonth, at('2026-12-28T03:00:00Z')), 'late');
  assert.equal(
    jobStatus(
      checkin,
      { lastRunMs: at('2026-12-29T09:00:00Z'), lastOk: true },
      at('2026-12-29T09:50:00Z'),
    ),
    'ok',
  );
});

test('weeks start on Monday (UTC)', () => {
  assert.equal(weekStart(at('2026-12-23T12:00:00Z')), '2026-12-21');
  assert.equal(weekStart(at('2026-12-21T00:00:00Z')), '2026-12-21');
  assert.equal(weekStart(at('2026-12-20T23:59:00Z')), '2026-12-14');
});

test('the funnel counts each step and each sign-up week', () => {
  const now = at('2026-12-23T12:00:00Z');
  const person = (
    created: string,
    confirmed: boolean,
    onboarded: boolean,
    last: string | null,
  ) => ({
    createdMs: at(created),
    confirmed,
    onboarded,
    lastLoggedOn: last,
  });
  const result = funnel(
    [
      person('2026-12-22T10:00:00Z', true, true, '2026-12-22'),
      person('2026-12-21T10:00:00Z', false, false, null),
      person('2026-11-02T10:00:00Z', true, true, '2026-12-20'),
      person('2026-11-03T10:00:00Z', true, true, '2026-11-10'),
      person('2025-01-01T10:00:00Z', true, false, null),
    ],
    now,
    8,
  );
  assert.deepEqual(
    result.steps.map((s) => s.count),
    [5, 4, 3, 3, 2],
  );
  // Signed up 4+ weeks ago: three people, one still logging.
  assert.deepEqual(result.stillLogging, { of: 3, count: 1 });
  assert.equal(result.weeks.length, 8);
  assert.deepEqual(result.weeks[0], {
    week: '2026-12-21',
    signedUp: 2,
    confirmed: 1,
    onboarded: 1,
    logged: 1,
    active: 1,
  });
  const nov = result.weeks.find((w) => w.week === '2026-11-02')!;
  assert.equal(nov.signedUp, 2);
  assert.equal(nov.active, 1);
});

test('alerts: over the cost limit, many failures, a late or failed job; small numbers never', () => {
  const calm = {
    coachCost: 1,
    coachCostLimit: 5,
    coachQuestions: 10,
    coachFailures: 4,
    emailsSent: 10,
    emailsFailed: 4,
    jobs: [{ label: 'Payday emails', status: 'ok' as const }],
  };
  assert.deepEqual(alertsFor(calm), []);
  const busy = alertsFor({
    ...calm,
    coachCost: 5.2,
    coachFailures: 6,
    emailsFailed: 5,
    jobs: [
      { label: 'Payday emails', status: 'late' },
      { label: 'Couple plan endings', status: 'failed' },
    ],
  });
  assert.deepEqual(
    busy.map((a) => a.key),
    [
      'coach-cost',
      'coach-failures',
      'email-failures',
      'job-late-Payday emails',
      'job-failed-Couple plan endings',
    ],
  );
  assert.match(busy[0].text, /\$5\.20 today, over your \$5 limit/);
  // A limit of 0 turns the cost alert off.
  assert.deepEqual(alertsFor({ ...calm, coachCost: 9, coachCostLimit: 0 }), []);
});

test('browser names for the login log', () => {
  const chromeMac =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
  assert.equal(browserName(chromeMac), 'Chrome on macOS');
  assert.equal(
    browserName(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
    ),
    'Safari on iPhone or iPad',
  );
  assert.equal(browserName(`${chromeMac} Edg/131.0`), 'Edge on macOS');
  assert.equal(
    browserName('Mozilla/5.0 (Windows NT 10.0; rv:133.0) Gecko/20100101 Firefox/133.0'),
    'Firefox on Windows',
  );
  assert.equal(browserName(undefined), 'A browser');
});

test('the app version and phone, as the app saves them', () => {
  assert.deepEqual(deviceLabel({ app: '1.0.2', platform: 'ios', os: '18.2', model: 'iPhone 15' }), {
    app: '1.0.2',
    phone: 'iPhone 15 (iOS 18.2)',
  });
  assert.deepEqual(deviceLabel({ app: '1.0.2', platform: 'android' }), {
    app: '1.0.2',
    phone: '(Android)',
  });
  assert.equal(deviceLabel(undefined), null);
  assert.equal(deviceLabel({ platform: 'ios' }), null);
});

test('days are UTC and counted oldest first', () => {
  const now = Date.UTC(2026, 11, 23, 15);
  assert.equal(dayKey(now), '2026-12-23');
  assert.deepEqual(lastDays(now, 3), ['2026-12-21', '2026-12-22', '2026-12-23']);
  assert.deepEqual(
    countByDay(
      [now, now - 3600_000, Date.UTC(2026, 11, 21, 1), Date.UTC(2026, 10, 1)],
      lastDays(now, 3),
    ),
    [
      { day: '2026-12-21', count: 1 },
      { day: '2026-12-22', count: 0 },
      { day: '2026-12-23', count: 2 },
    ],
  );
});

test('tally counts values, biggest first', () => {
  assert.deepEqual(tally(['en', 'fr', 'en', 'unknown']), [
    { name: 'en', count: 2 },
    { name: 'fr', count: 1 },
    { name: 'unknown', count: 1 },
  ]);
});

test("Coach's cost comes from the tokens of each model", () => {
  // 1M Haiku input at $0.10, 1M cached at $0.01, 0.1M output at $0.05; Sonnet 1M output at $10.
  assert.equal(
    coachCost({
      'claude-haiku-5-5': { input: 1e6, cacheRead: 1e6, output: 1e5 },
      'claude-sonnet-5-5': { output: 1e6, cacheWrite: 1e6 },
      'some-old-model': { input: 1e6 },
    }),
    0.16 + 10 + 2.5,
  );
  assert.equal(modelName('claude-haiku-5-5'), 'Haiku 5.5');
  assert.equal(modelName('claude-sonnet-5-5'), 'Sonnet 5.5');
  assert.equal(modelName('claude-opus-4-6'), 'Opus 4.6');
  assert.equal(modelName('other'), 'other');
});

test('login methods and the search email read plainly', () => {
  assert.deepEqual(loginMethods(['password', 'apple.com', 'google.com', 'phone']), [
    'Email and password',
    'Apple',
    'Google',
    'phone',
  ]);
  assert.equal(searchEmail('  Alex@Example.com '), 'alex@example.com');
  assert.equal(searchEmail('not an email'), null);
  assert.equal(searchEmail(42), null);
});

test('alerts on many server errors and a late backup', () => {
  const quiet = {
    coachCost: 0,
    coachCostLimit: 5,
    coachQuestions: 0,
    coachFailures: 0,
    emailsSent: 0,
    emailsFailed: 0,
    jobs: [],
  };
  assert.deepEqual(alertsFor({ ...quiet, serverErrors: [{ name: 'askCoach', count: 9 }] }), []);
  const errors = alertsFor({
    ...quiet,
    serverErrors: [
      { name: 'adminMe', count: 3 },
      { name: 'askCoach', count: 8 },
    ],
  });
  assert.equal(errors[0].key, 'server-errors');
  assert.match(errors[0].text, /11 server errors today, most in askCoach \(8\)/);
  assert.deepEqual(alertsFor({ ...quiet, backupsOn: false, backupAgeHours: null }), []);
  assert.deepEqual(alertsFor({ ...quiet, backupsOn: true, backupAgeHours: 30 }), []);
  assert.match(alertsFor({ ...quiet, backupsOn: true, backupAgeHours: 40 })[0].text, /40 hours/);
  assert.match(
    alertsFor({ ...quiet, backupsOn: true, backupAgeHours: null })[0].text,
    /no Firestore backup/,
  );
});

test('checks the app settings typed on the dashboard', () => {
  assert.equal(isVersion('1.2.0'), true);
  assert.equal(isVersion('2'), true);
  assert.equal(isVersion('1.2.0.1'), false);
  assert.equal(isVersion('v1'), false);
  assert.deepEqual(cleanAppConfig({ minVersion: '', notice: null }), {
    minVersion: null,
    notice: null,
  });
  assert.deepEqual(cleanAppConfig({ minVersion: '1.1.0' }), { minVersion: '1.1.0', notice: null });
  assert.match(String(cleanAppConfig({ minVersion: 'abc' })), /like 1\.2\.0/);
  assert.match(String(cleanAppConfig({ notice: { en: 'Hi', fr: '' } })), /English and in French/);
  assert.match(String(cleanAppConfig({ notice: { en: 'x'.repeat(201), fr: 'y' } })), /under 200/);
  assert.deepEqual(cleanAppConfig({ notice: { en: ' Hi ', fr: 'Salut', tone: 'warning' } }), {
    minVersion: null,
    notice: { en: 'Hi', fr: 'Salut', tone: 'warning' },
  });
  assert.equal(
    (cleanAppConfig({ notice: { en: 'a', fr: 'b', tone: 'loud' } }) as { notice: { tone: string } })
      .notice.tone,
    'info',
  );
});

import { cleanCoachSettings, readCoachSettings, COACH_SETTINGS_DEFAULT } from './admin';

test('Coach settings from the dashboard are checked', () => {
  const ok = {
    dailyLimit: 5,
    freeLimit: 3,
    freePeriod: 'month',
    proLimit: 120,
    freeModel: 'claude-haiku-5-5',
    proModel: 'claude-sonnet-5-5',
  };
  assert.deepEqual(
    cleanCoachSettings(
      {
        on: false,
        dailyLimit: 10,
        freeLimit: 10,
        freePeriod: 'day',
        proLimit: 150,
        notes: '  Pro launches Jan 5 ',
        freeModel: 'claude-sonnet-5-5',
        proModel: 'claude-opus-5-5',
      },
      1000,
    ),
    {
      on: false,
      dailyLimit: 10,
      freeLimit: 10,
      freePeriod: 'day',
      proLimit: 150,
      notes: 'Pro launches Jan 5',
      freeModel: 'claude-sonnet-5-5',
      proModel: 'claude-opus-5-5',
    },
  );
  assert.equal(
    cleanCoachSettings({ ...ok, dailyLimit: 31 }, 1000),
    'The daily limit is a whole number from 1 to 30.',
  );
  assert.equal(typeof cleanCoachSettings({ ...ok, dailyLimit: 0 }, 1000), 'string');
  assert.equal(typeof cleanCoachSettings({ ...ok, dailyLimit: 2.5 }, 1000), 'string');
  assert.equal(
    cleanCoachSettings({ ...ok, freeLimit: 0 }, 1000),
    'MonthFin Essential\'s questions are a whole number from 1 to 30.',
  );
  assert.equal(typeof cleanCoachSettings({ ...ok, freeLimit: 31 }, 1000), 'string');
  assert.equal(
    cleanCoachSettings({ ...ok, freePeriod: 'week' }, 1000),
    'Pick whether the questions come back each month or each day.',
  );
  assert.equal(
    cleanCoachSettings({ ...ok, proLimit: 301 }, 1000),
    "MonthFin Pro's questions a month are a whole number from 1 to 300.",
  );
  assert.equal(typeof cleanCoachSettings({ ...ok, proLimit: 0 }, 1000), 'string');
  assert.equal(typeof cleanCoachSettings({ ...ok, notes: 'x'.repeat(1001) }, 1000), 'string');
  assert.equal((cleanCoachSettings(ok, 1000) as { on: boolean }).on, true);
  assert.equal(
    cleanCoachSettings({ ...ok, proModel: 'gpt-5' }, 1000),
    'Pick a Claude model for MonthFin Essential and for MonthFin Pro.',
  );
});

test('stored Coach settings fall back to the defaults', () => {
  assert.deepEqual(readCoachSettings(undefined, undefined), COACH_SETTINGS_DEFAULT);
  assert.deepEqual(
    readCoachSettings(
      { coach: { on: false, dailyLimit: 99, freeLimit: 0, freePeriod: 'x', proLimit: 999 } },
      { notes: ' hi ', freeModel: 'nope' },
    ),
    {
      on: false,
      dailyLimit: 30,
      freeLimit: 30,
      freePeriod: 'month',
      proLimit: 120,
      notes: 'hi',
      freeModel: 'claude-haiku-5-5',
      proModel: 'claude-sonnet-5-5',
    },
  );
  const read = readCoachSettings(
    { coach: { dailyLimit: 12, freeLimit: 10, freePeriod: 'day', proLimit: 200 } },
    { proModel: 'claude-fable-5-2' },
  );
  assert.equal(read.proModel, 'claude-fable-5-2');
  assert.equal(read.dailyLimit, 12);
  assert.equal(read.freeLimit, 10);
  assert.equal(read.freePeriod, 'day');
  assert.equal(read.proLimit, 200);
});

import { cleanFeatures, FEATURE_KEYS } from './admin';

test('feature switches: only an explicit false turns a part off', () => {
  const all = cleanFeatures({ billHints: false, paydayPopup: 'no', other: false });
  assert.equal(all.billHints, false);
  assert.equal(all.paydayPopup, true);
  assert.deepEqual(Object.keys(all), [...FEATURE_KEYS]);
  assert.ok(Object.values(cleanFeatures(null)).every(Boolean));
});

test("the app's feature list matches the server's", async () => {
  const { readFileSync } = await import('node:fs');
  const app = readFileSync(`${__dirname}/../../src/lib/appConfig/logic.ts`, 'utf8');
  const list = app.slice(app.indexOf('FEATURE_KEYS = ['), app.indexOf('] as const'));
  assert.deepEqual(
    [...list.matchAll(/'([a-zA-Z]+)'/g)].map((m) => m[1]),
    [...FEATURE_KEYS],
  );
});

test('subscriptionOverview counts real plans and keeps test purchases apart', () => {
  const row = (fields: Partial<SubscriptionRow>): SubscriptionRow => ({
    plan: 'single',
    billing: 'monthly',
    expiresOn: '2027-01-20',
    willRenew: true,
    sandbox: false,
    ...fields,
  });
  const result = subscriptionOverview(
    [
      row({}),
      row({ plan: 'couple', billing: 'yearly' }),
      row({ willRenew: false, expiresOn: '2027-01-05' }),
      row({ willRenew: false, expiresOn: '2027-02-01' }),
      row({ expiresOn: '2026-12-20' }),
      row({ expiresOn: '2026-10-01' }),
      row({ sandbox: true }),
      row({ given: true, willRenew: false }),
      row({ plan: 'basic', trial: true }),
      row({ given: true, expiresOn: '2026-12-01' }),
    ],
    '2027-01-01',
  );
  assert.deepEqual(result, {
    active: 5,
    basic: 1,
    single: 3,
    couple: 1,
    monthly: 4,
    yearly: 1,
    renewing: 3,
    cancelled: 2,
    endingSoon: 1,
    endedRecently: 1,
    monthlyRevenueCents: Math.round(599 * 3 + 5999 / 12),
    tests: 1,
    given: 1,
    trials: 1,
  });
});

test('subscriptionEventKey keeps only the events we count', () => {
  assert.equal(subscriptionEventKey('INITIAL_PURCHASE'), 'INITIAL_PURCHASE');
  assert.equal(subscriptionEventKey('TEST'), null);
  assert.equal(subscriptionEventKey('__proto__'), null);
  assert.equal(subscriptionEventKey(7), null);
});

test('All people: a row holds account status only, and store tests are not Pro', () => {
  const user = {
    uid: 'u1',
    email: 'a@b.co',
    emailVerified: true,
    disabled: false,
    metadata: { creationTime: 'Mon, 21 Dec 2026 10:00:00 GMT' },
  };
  const row = userRow(
    user,
    { onboardedAt: 1, phoneLanguage: 'fr' },
    { expiresOn: '2027-01-20' },
    '2026-12-26',
  );
  assert.deepEqual(row, {
    uid: 'u1',
    email: 'a@b.co',
    createdAt: '2026-12-21T10:00:00.000Z',
    lastLogin: null,
    confirmed: true,
    onboarded: true,
    paused: false,
    plan: 'single',
    language: 'French',
  });
  assert.equal(userRow(user, undefined, { expiresOn: '2026-12-20' }, '2026-12-26').plan, null);
  assert.equal(
    userRow(user, undefined, { plan: 'basic', expiresOn: '2027-01-20', trial: true }, '2026-12-26')
      .plan,
    'trial',
  );
  assert.equal(
    userRow(user, undefined, { plan: 'basic', expiresOn: '2027-01-20' }, '2026-12-26').plan,
    'basic',
  );
  assert.equal(
    userRow(user, undefined, { expiresOn: '2027-01-20', sandbox: true }, '2026-12-26').plan,
    null,
  );
  const bare = userRow({ ...user, email: undefined }, undefined, undefined, '2026-12-26');
  assert.equal(bare.email, '');
  assert.equal(bare.onboarded, false);
  assert.equal(bare.language, null);
});

import { addEmailNote, cleanPausedEmails, EMAIL_HISTORY_MAX, PAUSABLE_EMAILS } from './admin';

test('emails: only an explicit true pauses a kind, and history keeps the newest 30', () => {
  const paused = cleanPausedEmails({ payday: true, wins: 'yes', verify: true });
  assert.deepEqual(Object.keys(paused), [...PAUSABLE_EMAILS]);
  assert.equal(paused.payday, true);
  assert.equal(paused.wins, false);
  assert.ok(!('verify' in paused));
  let list = addEmailNote(undefined, { kind: 'verify', at: 1, result: 'sent' });
  for (let i = 2; i <= 40; i++)
    list = addEmailNote(list, { kind: 'payday', at: i, result: 'sent' });
  assert.equal(list.length, EMAIL_HISTORY_MAX);
  assert.equal(list[0].at, 40);
  assert.deepEqual(addEmailNote(['junk', null], { kind: 'reset', at: 5, result: 'failed' }), [
    { kind: 'reset', at: 5, result: 'failed' },
  ]);
});

import { activityId, countLoggers, crashKey, CRASH_ALERT } from './admin';

test('crashes are counted by phone and version, and many in a day send an alert', () => {
  assert.equal(crashKey('ios', '1.0.3'), 'iPhone 1.0.3');
  assert.equal(crashKey('android', '1.2'), 'Android 1.2');
  assert.equal(crashKey('web', '1.0.3'), null);
  assert.equal(crashKey('ios', '1.0.3; drop'), null);
  const base = {
    coachCost: 0,
    coachCostLimit: 5,
    coachQuestions: 0,
    coachFailures: 0,
    emailsSent: 0,
    emailsFailed: 0,
    jobs: [],
  };
  assert.equal(
    alertsFor({ ...base, crashes: [{ name: 'iPhone 1.0.3', count: CRASH_ALERT - 1 }] }).length,
    0,
  );
  const [alert] = alertsFor({
    ...base,
    crashes: [
      { name: 'Android 1.0.3', count: 1 },
      { name: 'iPhone 1.0.3', count: 4 },
    ],
  });
  assert.equal(alert.key, 'app-crashes');
  assert.match(alert.text, /5 times today, most on iPhone 1\.0\.3 \(4\)/);
});

test('people who logged in a day are counted once each, admins left out', () => {
  const a = activityId('alice');
  assert.equal(a.length, 16);
  assert.notEqual(a, activityId('bob'));
  assert.equal(
    countLoggers([a, a, activityId('bob'), activityId('admin')], new Set([activityId('admin')])),
    2,
  );
  assert.equal(countLoggers(undefined, new Set()), 0);
});
