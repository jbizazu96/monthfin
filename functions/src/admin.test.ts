import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  asAdmin,
  canDo,
  coachCost,
  countByDay,
  dayKey,
  isAdminAction,
  lastDays,
  loginMethods,
  modelName,
  searchEmail,
  tally,
} from './admin';

test('only documents with a known role are admins', () => {
  assert.deepEqual(asAdmin({ role: 'owner' }), { role: 'owner' });
  assert.deepEqual(asAdmin({ role: 'support', email: 'x' }), { role: 'support' });
  assert.equal(asAdmin({ role: 'admin' }), null);
  assert.equal(asAdmin({}), null);
  assert.equal(asAdmin(undefined), null);
});

test('support can do everything but delete an account', () => {
  assert.ok(isAdminAction('sendReset'));
  assert.ok(!isAdminAction('readBudget'));
  assert.ok(canDo('support', 'sendVerify'));
  assert.ok(canDo('support', 'clearJoinLock'));
  assert.ok(!canDo('support', 'deleteAccount'));
  assert.ok(canDo('owner', 'deleteAccount'));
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
  assert.equal(modelName('claude-haiku-5-5'), 'Haiku');
  assert.equal(modelName('claude-sonnet-5-5'), 'Sonnet');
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
