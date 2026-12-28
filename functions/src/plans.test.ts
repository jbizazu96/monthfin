import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addDaysToKey,
  asCouple,
  asSubscription,
  coupleCopy,
  coupleStep,
  graceEndsOn,
  hasPro,
  paysForCouple,
  type OwnSubscription,
} from './plans';

const own = (plan: 'single' | 'couple', expiresOn: string): OwnSubscription => ({
  plan,
  billing: 'yearly',
  expiresOn,
  willRenew: true,
});

test('reads a subscription and refuses a broken one', () => {
  assert.deepEqual(
    asSubscription({
      plan: 'couple',
      billing: 'monthly',
      expiresOn: '2027-01-10',
      willRenew: true,
    }),
    { plan: 'couple', billing: 'monthly', expiresOn: '2027-01-10', willRenew: true },
  );
  assert.equal(asSubscription({ plan: 'single', expiresOn: '2027-01-10' })?.billing, 'yearly');
  // A store test purchase stays marked, so the dashboard can give a plan over it.
  assert.equal(
    asSubscription({ plan: 'couple', expiresOn: '2027-01-10', sandbox: true })?.sandbox,
    true,
  );
  assert.equal(asSubscription({ plan: 'family', expiresOn: '2027-01-10' }), null);
  assert.equal(asSubscription({ plan: 'single', expiresOn: 'soon' }), null);
  assert.equal(asSubscription(undefined), null);
});

test('reads the household Couple copy', () => {
  assert.deepEqual(asCouple({ ownerId: 'o', expiresOn: '2027-01-10' }), {
    ownerId: 'o',
    expiresOn: '2027-01-10',
  });
  assert.equal(
    asCouple({ ownerId: 'o', expiresOn: '2027-01-10', endNoticeFor: '2027-01-10' })?.endNoticeFor,
    '2027-01-10',
  );
  assert.equal(asCouple({ ownerId: '', expiresOn: '2027-01-10' }), null);
  assert.equal(asCouple({ ownerId: 'o' }), null);
  assert.equal(asCouple('couple'), null);
  assert.equal(asCouple(null), null);
});

test('counts days across months and years', () => {
  assert.equal(addDaysToKey('2026-12-28', 7), '2027-01-04');
  assert.equal(graceEndsOn({ ownerId: 'o', expiresOn: '2027-02-25' }), '2027-03-04');
});

test('gives Pro to a payer, and to the partner until 7 days after Couple ends', () => {
  const today = '2026-12-19';
  assert.equal(hasPro({ uid: 'a', own: own('single', today), couple: null, today }), true);
  assert.equal(hasPro({ uid: 'a', own: own('single', '2026-12-18'), couple: null, today }), false);
  const couple = { ownerId: 'o', expiresOn: '2026-12-12' };
  assert.equal(hasPro({ uid: 'p', own: null, couple, today }), true); // grace until Dec 19
  assert.equal(hasPro({ uid: 'p', own: null, couple, today: '2026-12-20' }), false);
  assert.equal(hasPro({ uid: 'o', own: null, couple, today }), false); // the owner has no grace
  assert.equal(hasPro({ uid: 'p', own: null, couple: null, today }), false);
});

test('only a paid Couple plan lets the owner invite', () => {
  assert.equal(paysForCouple(own('couple', '2027-01-01'), '2026-12-19'), true);
  assert.equal(paysForCouple(own('single', '2027-01-01'), '2026-12-19'), false);
  assert.equal(paysForCouple(own('couple', '2026-12-18'), '2026-12-19'), false);
  assert.equal(paysForCouple(null, '2026-12-19'), false);
});

test('tells once when Couple ends, then ends it after the grace days', () => {
  const couple = { ownerId: 'o', expiresOn: '2026-12-12' };
  assert.equal(coupleStep(couple, '2026-12-12'), 'none');
  assert.equal(coupleStep(couple, '2026-12-13'), 'notify');
  assert.equal(coupleStep({ ...couple, endNoticeFor: '2026-12-12' }, '2026-12-13'), 'none');
  // Renewed later and ended again: a new notice.
  assert.equal(coupleStep({ ...couple, endNoticeFor: '2026-11-12' }, '2026-12-13'), 'notify');
  assert.equal(coupleStep(couple, '2026-12-19'), 'notify');
  assert.equal(coupleStep(couple, '2026-12-20'), 'end');
});

test('copies only an owner’s Couple plan onto the household', () => {
  assert.deepEqual(coupleCopy('o', own('couple', '2027-01-10'), true), {
    ownerId: 'o',
    expiresOn: '2027-01-10',
  });
  assert.equal(coupleCopy('o', own('couple', '2027-01-10'), false), null);
  assert.equal(coupleCopy('o', own('single', '2027-01-10'), true), null);
  assert.equal(coupleCopy('o', null, true), null);
});

import { giftPlan, keepGiven } from './plans';

test('a plan given from the dashboard runs whole months and never renews', () => {
  assert.deepEqual(giftPlan('single', 3, '2026-12-26'), {
    plan: 'single',
    billing: 'monthly',
    expiresOn: '2027-03-25',
    willRenew: false,
    given: true,
  });
  assert.equal(giftPlan('couple', 1, '2027-01-31').expiresOn, '2027-02-27');
  assert.equal(giftPlan('single', 12, '2026-12-26').expiresOn, '2027-12-25');
  const given = giftPlan('single', 1, '2026-12-26');
  // The store has nothing: the gift stays. A real purchase replaces it. An ended gift goes.
  assert.deepEqual(keepGiven(null, given, '2026-12-27'), given);
  const bought = {
    plan: 'couple' as const,
    billing: 'yearly' as const,
    expiresOn: '2027-12-27',
    willRenew: true,
  };
  assert.deepEqual(keepGiven(bought, given, '2026-12-27'), bought);
  assert.equal(keepGiven(null, given, '2027-02-01'), null);
  // A TestFlight purchase doesn't replace a running gift; once the gift ends, it counts.
  assert.deepEqual(keepGiven({ ...bought, sandbox: true }, given, '2026-12-27'), given);
  assert.deepEqual(keepGiven({ ...bought, sandbox: true }, given, '2027-02-01'), {
    ...bought,
    sandbox: true,
  });
  assert.equal(keepGiven(null, { ...bought, given: undefined }, '2026-12-27'), null);
});

import { planNow } from './plans';

test('the plan today: their own (trial too), or the partner’s Couple, whichever is more', () => {
  const today = '2026-12-26';
  const basic: OwnSubscription = {
    plan: 'basic',
    billing: 'monthly',
    expiresOn: '2027-01-08',
    willRenew: true,
    trial: true,
  };
  assert.equal(planNow({ uid: 'a', own: null, couple: null, today }), 'none');
  assert.equal(planNow({ uid: 'a', own: basic, couple: null, today }), 'basic');
  assert.equal(hasPro({ uid: 'a', own: basic, couple: null, today }), false);
  // The trial or plan ended: nothing.
  assert.equal(planNow({ uid: 'a', own: basic, couple: null, today: '2027-01-09' }), 'none');
  const couple = { ownerId: 'o', expiresOn: '2027-06-01' };
  assert.equal(planNow({ uid: 'p', own: basic, couple, today }), 'couple');
  assert.equal(planNow({ uid: 'p', own: own('single', '2027-06-01'), couple, today }), 'single');
  assert.equal(planNow({ uid: 'o', own: null, couple, today }), 'none');
});
