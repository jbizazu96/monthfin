import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  actionLink,
  cleanEmail,
  escapeHtml,
  isPayday,
  localDateKey,
  MAX_EMAILS_PER_HOUR,
  nextPayday,
  nextSendTimes,
  paydayEmail,
  resetEmail,
  verifyEmail,
} from './email';

test('email buttons open MonthFin’s own page', () => {
  const firebase =
    'https://monthfin.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=AbC-12_x&apiKey=KEY1&lang=en&continueUrl=x';
  assert.equal(
    actionLink(firebase),
    'https://monthfin.web.app/auth/action?mode=resetPassword&oobCode=AbC-12_x&apiKey=KEY1',
  );
  assert.throws(() => actionLink('https://monthfin.firebaseapp.com/__/auth/action?mode=x'));
});

test('names and links are escaped in the HTML', () => {
  assert.equal(
    escapeHtml('<b>"Al" & Bo\'s</b>'),
    '&lt;b&gt;&quot;Al&quot; &amp; Bo&#39;s&lt;/b&gt;',
  );
  const email = verifyEmail('<script>', 'https://x.test/a?b=1&c=2', 2026);
  assert.ok(!email.html.includes('<script>'));
  assert.ok(email.html.includes('https://x.test/a?b=1&amp;c=2'));
  assert.ok(email.text.includes('https://x.test/a?b=1&c=2'));
});

test('each email has the logo, its button and no amounts', () => {
  const verify = verifyEmail('Ana', 'https://link', 2026);
  assert.equal(verify.subject, 'Confirm your email for MonthFin');
  assert.ok(verify.html.includes('cid:monthfin-logo'));
  assert.ok(verify.html.includes('Confirm email'));
  assert.ok(verify.html.includes('Hi Ana,'));
  const reset = resetEmail('', 'a@b.co', 'https://link', 2026);
  assert.ok(reset.html.includes('Reset password'));
  assert.ok(reset.html.includes('Hi,'));
  const payday = paydayEmail('Ana', 2026);
  assert.equal(payday.subject, 'It’s payday');
  assert.ok(payday.html.includes('Happy payday, Ana!'));
  assert.ok(!payday.html.includes('$'));
  assert.ok(payday.html.includes('Payday email'));
});

test('at most 3 verification or reset emails an hour', () => {
  const hour = 3600 * 1000;
  assert.deepEqual(nextSendTimes(undefined, 1000), [1000]);
  const full = [1, 2, 3].map((n) => n * 1000);
  assert.equal(MAX_EMAILS_PER_HOUR, 3);
  assert.equal(nextSendTimes(full, 5000), null);
  // An hour later the old ones no longer count.
  assert.deepEqual(nextSendTimes(full, 2500 + hour), [3000, 2500 + hour]);
  assert.deepEqual(nextSendTimes(['x', 2000], 4000), [2000, 4000]);
});

test('email addresses are checked and lowercased', () => {
  assert.equal(cleanEmail(' Ana@Example.COM '), 'ana@example.com');
  assert.equal(cleanEmail('nope'), null);
  assert.equal(cleanEmail(42), null);
});

test('the date in a time zone', () => {
  const t = Date.UTC(2026, 11, 18, 3); // 3 AM UTC on Dec 18 = Dec 17 in Chicago
  assert.equal(localDateKey(t, 'America/Chicago'), '2026-12-17');
  assert.equal(localDateKey(t, 'Europe/Paris'), '2026-12-18');
  assert.equal(localDateKey(t, 'Not/AZone'), '2026-12-17');
});

test('paydays follow the same rules as the app', () => {
  assert.equal(nextPayday('2026-12-11', 'biweekly'), '2026-12-25');
  assert.equal(nextPayday('2026-01-31', 'monthly'), '2026-02-28');
  assert.equal(nextPayday('2026-02-28', 'monthly', 31), '2026-03-31');
  assert.equal(nextPayday('2026-12-15', 'monthly'), '2027-01-15');
  assert.equal(nextPayday('2028-02-29', 'yearly'), '2029-02-28');
  const biweekly = { nextDate: '2026-12-04', frequency: 'biweekly' };
  assert.equal(isPayday(biweekly, '2026-12-04'), true);
  // Not confirmed since: the later paydays still count.
  assert.equal(isPayday(biweekly, '2026-12-18'), true);
  assert.equal(isPayday(biweekly, '2026-12-17'), false);
  assert.equal(isPayday({ nextDate: '2026-12-20', frequency: 'weekly' }, '2026-12-18'), false);
  assert.equal(isPayday({ nextDate: 'soon', frequency: 'weekly' }, '2026-12-18'), false);
  assert.equal(isPayday({ nextDate: '2026-12-18', frequency: 'daily' }, '2026-12-18'), false);
});
