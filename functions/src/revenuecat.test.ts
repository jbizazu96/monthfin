import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  eventUids,
  planForProduct,
  subscriptionFromSubscriber,
  webhookAuthValid,
} from './revenuecat';

const NOW = Date.parse('2027-01-10T12:00:00Z');

test('planForProduct reads our four products, Google base plans too', () => {
  assert.deepEqual(planForProduct('monthfin_pro_couple_yearly'), {
    plan: 'couple',
    billing: 'yearly',
  });
  assert.deepEqual(planForProduct('monthfin_pro_single_monthly:monthly'), {
    plan: 'single',
    billing: 'monthly',
  });
  assert.equal(planForProduct('something_else'), null);
  assert.equal(planForProduct(undefined), null);
});

test('webhookAuthValid takes the secret as is or after Bearer', () => {
  assert.equal(webhookAuthValid('s3cret', 's3cret'), true);
  assert.equal(webhookAuthValid('Bearer s3cret', 's3cret'), true);
  assert.equal(webhookAuthValid('s3cre', 's3cret'), false);
  assert.equal(webhookAuthValid('', 's3cret'), false);
  assert.equal(webhookAuthValid('', ''), false);
});

test('eventUids gathers everyone, skips anonymous ids and repeats', () => {
  assert.deepEqual(
    eventUids({
      app_user_id: 'uidA',
      original_app_user_id: '$RCAnonymousID:123',
      aliases: ['uidA', '$RCAnonymousID:123'],
    }),
    ['uidA'],
  );
  assert.deepEqual(
    eventUids({ type: 'TRANSFER', transferred_from: ['uidA'], transferred_to: ['uidB'] }),
    ['uidA', 'uidB'],
  );
  assert.deepEqual(eventUids({ app_user_id: 'a/b' }), []);
  assert.deepEqual(eventUids(null), []);
});

const subscriber = (fields: Record<string, unknown> = {}, sub: Record<string, unknown> = {}) => ({
  entitlements: {
    monthfin_pro: {
      product_identifier: 'monthfin_pro_couple_monthly',
      expires_date: '2027-02-09T08:00:00Z',
      ...fields,
    },
  },
  subscriptions: {
    monthfin_pro_couple_monthly: { unsubscribe_detected_at: null, ...sub },
  },
});

test('subscriptionFromSubscriber: an active plan renews', () => {
  assert.deepEqual(subscriptionFromSubscriber(subscriber(), NOW), {
    plan: 'couple',
    billing: 'monthly',
    expiresOn: '2027-02-09',
    willRenew: true,
  });
});

test('subscriptionFromSubscriber marks store test purchases', () => {
  assert.equal(
    subscriptionFromSubscriber(subscriber({}, { is_sandbox: true }), NOW)?.sandbox,
    true,
  );
  assert.equal(subscriptionFromSubscriber(subscriber(), NOW)?.sandbox, undefined);
});

test('subscriptionFromSubscriber: cancelled or refunded does not renew', () => {
  const cancelled = subscriptionFromSubscriber(
    subscriber({}, { unsubscribe_detected_at: '2027-01-05T00:00:00Z' }),
    NOW,
  );
  assert.equal(cancelled?.willRenew, false);
  const refunded = subscriptionFromSubscriber(
    subscriber({}, { refunded_at: '2027-01-05T00:00:00Z' }),
    NOW,
  );
  assert.equal(refunded?.willRenew, false);
});

test('subscriptionFromSubscriber: an ended plan keeps its last day', () => {
  assert.deepEqual(
    subscriptionFromSubscriber(subscriber({ expires_date: '2027-01-01T00:00:00Z' }), NOW),
    { plan: 'couple', billing: 'monthly', expiresOn: '2027-01-01', willRenew: false },
  );
});

test('subscriptionFromSubscriber: nothing without the entitlement or a known product', () => {
  assert.equal(subscriptionFromSubscriber({ entitlements: {} }, NOW), null);
  assert.equal(subscriptionFromSubscriber(subscriber({ product_identifier: 'other' }), NOW), null);
  assert.equal(subscriptionFromSubscriber(subscriber({ expires_date: null }), NOW), null);
  assert.equal(subscriptionFromSubscriber(null, NOW), null);
});

test('subscriptionFromSubscriber: MonthFin Essential and the free trial', () => {
  const basic = {
    entitlements: {
      monthfin: {
        product_identifier: 'monthfin_basic_yearly',
        expires_date: '2027-01-20T08:00:00Z',
      },
    },
    subscriptions: { monthfin_basic_yearly: { period_type: 'trial' } },
  };
  assert.deepEqual(subscriptionFromSubscriber(basic, NOW), {
    plan: 'basic',
    billing: 'yearly',
    expiresOn: '2027-01-20',
    willRenew: true,
    trial: true,
  });
  // Both entitlements on a Pro product: the one that lasts longest is read.
  const both = subscriber();
  (both.entitlements as Record<string, unknown>).monthfin = {
    product_identifier: 'monthfin_pro_couple_monthly',
    expires_date: '2027-03-09T08:00:00Z',
  };
  assert.equal(subscriptionFromSubscriber(both, NOW)?.expiresOn, '2027-03-09');
});
