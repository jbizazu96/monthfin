import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  asPartnerPrefs,
  localHour,
  partnerMessage,
  partnerSkipReason,
  CODE_ALPHABET,
  cleanName,
  addWrongTry,
  asJoinAttempts,
  countsAsWrong,
  JOIN_PAUSE_MS,
  joinLocked,
  joinProblem,
  leavePlan,
  makeCode,
  MAX_MEMBERS,
  memberLimit,
  inviteProblem,
  removeProblem,
  removedNote,
  normalizeCode,
  type HouseholdDoc,
} from './logic';

test('codes are 6 easy-to-read characters', () => {
  assert.equal(
    makeCode(() => 0),
    '222222',
  );
  const code = makeCode((max) => Math.floor(Math.random() * max));
  assert.equal(code.length, 6);
  for (const char of code) assert.ok(CODE_ALPHABET.includes(char));
  for (const confusing of ['0', 'O', '1', 'I', 'L']) assert.ok(!CODE_ALPHABET.includes(confusing));
});

test('typed codes are cleaned up', () => {
  assert.equal(normalizeCode('7kq2px'), '7KQ2PX');
  assert.equal(normalizeCode('MF-7KQ2PX'), '7KQ2PX');
  assert.equal(normalizeCode(' 7KQ 2PX '), '7KQ2PX');
  assert.equal(normalizeCode('7KQ-2PX'), '7KQ2PX');
  assert.equal(normalizeCode('MF7KQ2'), 'MF7KQ2');
  assert.equal(normalizeCode('7KQ2P'), null);
  assert.equal(normalizeCode('7KQ2P0'), null);
  assert.equal(normalizeCode(42), null);
});

test('names are trimmed and limited', () => {
  assert.equal(cleanName('  Maria  '), 'Maria');
  assert.equal(cleanName('Ana   Lucia'), 'Ana Lucia');
  assert.equal(cleanName('   '), null);
  assert.equal(cleanName('x'.repeat(61)), null);
  assert.equal(cleanName(undefined), null);
});

const household = (memberIds: string[]): HouseholdDoc => ({
  ownerId: memberIds[0],
  memberIds,
  members: Object.fromEntries(memberIds.map((id) => [id, { name: id, role: 'member' }])),
});
const base = {
  uid: 'maria',
  nowMs: 1000,
  invite: { householdId: 'h1', createdBy: 'josue', expiresAtMs: 2000 },
  household: household(['josue']),
  currentHouseholdId: null,
  currentHouseholdActive: false,
};

test('who can join', () => {
  assert.equal(joinProblem(base), null);
  assert.equal(joinProblem({ ...base, invite: null }), 'not-found');
  assert.equal(joinProblem({ ...base, household: null }), 'not-found');
  assert.equal(joinProblem({ ...base, nowMs: 2000 }), 'expired');
  assert.equal(
    joinProblem({ ...base, household: household(['josue', 'maria']) }),
    'already-member',
  );
  assert.equal(
    joinProblem({ ...base, currentHouseholdId: 'h2', currentHouseholdActive: true }),
    'has-household',
  );
  // A household that was deleted (or removed them) doesn't count.
  assert.equal(
    joinProblem({ ...base, currentHouseholdId: 'h2', currentHouseholdActive: false }),
    null,
  );
  const full = {
    ...household(Array.from({ length: MAX_MEMBERS }, (_, i) => `m${i}`)),
    audience: 'couple',
  };
  assert.equal(joinProblem({ ...base, household: full }), 'household-full');
});

test('just me holds 1, a couple 2, an old family household 2', () => {
  assert.equal(memberLimit('solo'), 1);
  assert.equal(memberLimit('couple'), 2);
  assert.equal(memberLimit('family'), 2);
  assert.equal(memberLimit(undefined), 2);
  const solo = { ...household(['josue']), audience: 'solo' };
  assert.equal(joinProblem({ ...base, household: solo }), 'household-full');
  assert.equal(inviteProblem(solo, 'josue'), 'full');
  const couple = { ...household(['josue', 'kerene']), audience: 'couple' };
  assert.equal(joinProblem({ ...base, household: couple }), 'household-full');
  const half = { ...household(['josue']), audience: 'couple' };
  assert.equal(joinProblem({ ...base, household: half }), null);
});

test('only the owner invites, while there is room', () => {
  const half = { ...household(['josue']), audience: 'couple' };
  assert.equal(inviteProblem(half, 'josue'), null);
  const both = { ...household(['josue', 'kerene']), audience: 'couple' };
  assert.equal(inviteProblem(both, 'kerene'), 'not-owner');
  assert.equal(inviteProblem(both, 'josue'), 'full');
  const family = { ...household(['josue', 'kerene']), audience: 'family' };
  assert.equal(inviteProblem(family, 'josue'), 'full');
});

test('with MonthFin Pro live, only an owner paying for Couple invites one person', () => {
  const solo = { ...household(['josue']), audience: 'solo' };
  assert.equal(inviteProblem(solo, 'josue', false), 'needs-couple');
  assert.equal(inviteProblem(solo, 'josue', true), null);
  const both = { ...household(['josue', 'kerene']), audience: 'couple' };
  assert.equal(inviteProblem(both, 'josue', true), 'full');
  assert.equal(inviteProblem(both, 'kerene', true), 'not-owner');
});

test('only the owner removes, and never the owner', () => {
  const h = household(['josue', 'kerene']);
  assert.equal(removeProblem(h, 'josue', 'kerene'), null);
  assert.equal(removeProblem(h, 'kerene', 'josue'), 'not-owner');
  assert.equal(removeProblem(h, 'josue', 'josue'), 'is-owner');
  assert.equal(removeProblem(h, 'josue', 'maria'), 'not-member');
});

test('the note left for a removed person', () => {
  const h = { ...household(['josue', 'kerene']), name: ' Josue’s household ' };
  assert.deepEqual(removedNote(h), { householdName: 'Josue’s household', ownerName: 'josue' });
  const bare = { ...household(['josue']), members: {} };
  assert.deepEqual(removedNote(bare), {
    householdName: 'your shared budget',
    ownerName: 'The owner',
  });
});

test('leaving a household', () => {
  assert.deepEqual(leavePlan(household(['josue']), 'josue'), {
    deleteHousehold: true,
    memberIds: [],
    ownerId: 'josue',
  });
  assert.deepEqual(leavePlan(household(['josue', 'maria']), 'josue'), {
    deleteHousehold: false,
    memberIds: ['maria'],
    ownerId: 'maria',
  });
  assert.deepEqual(leavePlan(household(['josue', 'maria']), 'maria'), {
    deleteHousehold: false,
    memberIds: ['josue'],
    ownerId: 'josue',
  });
});

test('partner activity: only others’ big expenses, outside quiet hours', () => {
  const prefs = asPartnerPrefs({
    partner: true,
    partnerMinCents: 10000,
    quietStartHour: 22,
    quietEndHour: 7,
    timeZone: 'America/New_York',
  });
  // 2026-12-17 15:00 UTC is 10 AM in New York; 04:00 UTC is 11 PM the night before.
  const day = Date.UTC(2026, 11, 17, 15);
  const night = Date.UTC(2026, 11, 17, 4);
  const big = { type: 'expense', amountCents: 25000, memberId: 'ana' };
  assert.equal(partnerSkipReason(big, 'josue', prefs, day), null);
  assert.equal(partnerSkipReason(big, 'josue', prefs, night), 'their quiet hours');
  assert.equal(partnerSkipReason(big, 'ana', prefs, day), 'their own entry');
  assert.equal(
    partnerSkipReason({ ...big, amountCents: 9999 }, 'josue', prefs, day),
    'below the amount they chose',
  );
  assert.equal(
    partnerSkipReason({ ...big, type: 'income' }, 'josue', prefs, day),
    'not an expense',
  );
  assert.equal(
    partnerSkipReason(big, 'josue', { ...prefs!, partner: false }, day),
    'partner activity is off',
  );
  assert.equal(partnerSkipReason(big, 'josue', null, day), 'partner activity is off');
  assert.equal(partnerSkipReason(big, 'josue', { ...prefs!, quiet: false }, night), null);
});

test('local hour falls back for unknown time zones; message has no amount', () => {
  assert.equal(localHour(Date.UTC(2026, 11, 17, 15), 'Not/AZone'), 9);
  assert.equal(localHour(Date.UTC(2026, 11, 17, 15), ''), 9);
  assert.deepEqual(partnerMessage('Ana'), {
    title: 'Ana logged a big expense',
    body: 'Open MonthFin to see it.',
  });
});

test('three wrong codes pause joining for an hour, then it starts over', () => {
  const now = 1_000_000;
  let attempts = asJoinAttempts(undefined);
  assert.deepEqual(attempts, { wrong: 0, lockedUntilMs: 0 });
  attempts = addWrongTry(attempts, now);
  attempts = addWrongTry(attempts, now);
  assert.equal(attempts.wrong, 2);
  assert.equal(joinLocked(attempts, now), false);
  attempts = addWrongTry(attempts, now);
  assert.deepEqual(attempts, { wrong: 0, lockedUntilMs: now + JOIN_PAUSE_MS });
  assert.equal(joinLocked(attempts, now + JOIN_PAUSE_MS - 1), true);
  assert.equal(joinLocked(attempts, now + JOIN_PAUSE_MS), false);
  // After the pause, a wrong code is the first of three again.
  assert.deepEqual(addWrongTry(attempts, now + JOIN_PAUSE_MS + 5), { wrong: 1, lockedUntilMs: 0 });
});

test('only codes that do not work count as wrong tries', () => {
  assert.equal(countsAsWrong('not-found'), true);
  assert.equal(countsAsWrong('expired'), true);
  assert.equal(countsAsWrong('has-household'), false);
  assert.equal(countsAsWrong('household-full'), false);
  assert.equal(countsAsWrong(null), false);
  assert.deepEqual(asJoinAttempts({ wrong: 'x', lockedUntilMs: 5 }), {
    wrong: 0,
    lockedUntilMs: 5,
  });
});
