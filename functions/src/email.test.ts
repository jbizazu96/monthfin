import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';

import {
  APP_LINK,
  opensAppLinks,
  versionAtLeast,
  cleanReply,
  feedbackReplyEmail,
  accountDeletedEmail,
  adminAlertEmail,
  adminDigestEmail,
  ADMIN_URL,
  emailBlockKey,
  webhookBlock,
  webhookSignatureValid,
  newWinIds,
  winsEmail,
  winWords,
  actionLink,
  checkinEmail,
  checkinMonth,
  cleanEmail,
  freshPasswordChange,
  isUnsubscribeKind,
  memberJoinedEmail,
  passwordChangedEmail,
  unsubscribeLinks,
  welcomeEmail,
  escapeHtml,
  isPayday,
  localDateKey,
  MAX_EMAILS_PER_HOUR,
  nextPayday,
  nextSendTimes,
  paydayEmail,
  resetEmail,
  verifyEmail,
  coupleEndedOwnerEmail,
  coupleEndedPartnerEmail,
  shortDate,
} from './email';

test('email buttons open MonthFin’s own page', () => {
  const firebase =
    'https://monthfin.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=AbC-12_x&apiKey=KEY1&lang=en&continueUrl=x';
  assert.equal(
    actionLink(firebase),
    'https://www.monthfin.com/auth/action?mode=resetPassword&oobCode=AbC-12_x&apiKey=KEY1',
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
  const payday = paydayEmail('Ana', 2026, 'https://stop/payday');
  assert.equal(payday.subject, 'It’s payday');
  assert.ok(payday.html.includes('Happy payday, Ana!'));
  assert.ok(!payday.html.includes('$'));
  assert.ok(payday.html.includes('Payday email'));
  assert.ok(payday.html.includes('Stop payday emails'));
  assert.ok(payday.text.includes('https://stop/payday'));
});

test('the new emails say the right thing, with no amounts', () => {
  const checkin = checkinEmail('Ana', 'December', 'January', 2026, 'https://stop/checkin');
  assert.equal(checkin.subject, 'Time for your December check-in');
  assert.ok(checkin.html.includes('plan January'));
  assert.ok(checkin.html.includes('Stop check-in emails'));
  const welcomeOwner = welcomeEmail('Ana', false, 2026);
  assert.ok(welcomeOwner.html.includes('Welcome, Ana!'));
  assert.ok(welcomeOwner.html.includes('Invite'));
  const welcomeJoined = welcomeEmail('Bo', true, 2026);
  assert.ok(welcomeJoined.html.includes('You’re in!'));
  assert.ok(!welcomeJoined.html.includes('Invite them'));
  const changed = passwordChangedEmail('Ana', 'a@b.co', 2026);
  assert.ok(changed.html.includes('a@b.co'));
  assert.ok(changed.html.includes('Forgot password?'));
  const deleted = accountDeletedEmail('', 2026);
  assert.ok(deleted.html.includes('Hi,'));
  assert.ok(deleted.html.includes('info@monthfin.com'));
  const joined = memberJoinedEmail('Ana', '<Bo>', 'Lee family', 2026);
  assert.equal(joined.subject, '<Bo> joined your MonthFin budget');
  assert.ok(joined.html.includes('&lt;Bo&gt;'));
  assert.ok(!joined.html.includes('<Bo>'));
  assert.ok(joined.html.includes('Remove'));
  assert.equal(
    memberJoinedEmail('Ana', ' ', 'X', 2026).subject,
    'Someone joined your MonthFin budget',
  );
  for (const email of [checkin, welcomeOwner, changed, deleted, joined]) {
    assert.ok(email.html.includes('cid:monthfin-logo'));
    assert.ok(!email.html.includes('$'));
  }
});

test('unsubscribe links carry the person, the kind and the secret', () => {
  const links = unsubscribeLinks('uid1', 'payday', 'tok');
  assert.equal(links.page, 'https://www.monthfin.com/email/unsubscribe?u=uid1&k=payday&t=tok');
  assert.equal(
    links.oneClick,
    'https://us-central1-monthfin.cloudfunctions.net/emailUnsubscribe?u=uid1&k=payday&t=tok',
  );
  assert.equal(isUnsubscribeKind('checkin'), true);
  assert.equal(isUnsubscribeKind('welcome'), false);
  assert.equal(isUnsubscribeKind('toString'), false);
});

test('a password change counts only when it is fresh and not the sign-up', () => {
  const now = Date.UTC(2026, 11, 18, 12);
  const created = new Date(Date.UTC(2026, 0, 1)).toUTCString();
  const at = (ms: number) => new Date(ms).toUTCString();
  const twoMinAgo = Math.floor((now - 2 * 60 * 1000) / 1000) * 1000;
  assert.equal(
    freshPasswordChange({ tokensValidAfterTime: at(twoMinAgo), creationTime: created }, now),
    twoMinAgo,
  );
  // Too old.
  assert.equal(
    freshPasswordChange(
      { tokensValidAfterTime: at(now - 60 * 60 * 1000), creationTime: created },
      now,
    ),
    null,
  );
  // Brand-new account: that's the sign-up, not a change.
  assert.equal(
    freshPasswordChange({ tokensValidAfterTime: at(twoMinAgo), creationTime: at(twoMinAgo) }, now),
    null,
  );
  assert.equal(freshPasswordChange({}, now), null);
});

test('the check-in email goes 2 days before the month ends, then the 1st, 3rd and 5th', () => {
  assert.deepEqual(checkinMonth('2026-12-29'), {
    month: '2026-12',
    label: 'December',
    nextLabel: 'January',
    late: false,
  });
  assert.equal(checkinMonth('2027-02-26')?.nextLabel, 'March');
  assert.equal(checkinMonth('2028-02-27')?.month, '2028-02');
  assert.equal(checkinMonth('2027-04-28')?.month, '2027-04');
  assert.equal(checkinMonth('2026-12-28'), null);
  assert.equal(checkinMonth('2026-12-30'), null);
  assert.deepEqual(checkinMonth('2027-01-01'), {
    month: '2026-12',
    label: 'December',
    nextLabel: 'January',
    late: true,
  });
  assert.equal(checkinMonth('2027-03-03')?.month, '2027-02');
  assert.equal(checkinMonth('2027-03-05')?.late, true);
  assert.equal(checkinMonth('2027-03-02'), null);
  assert.equal(checkinMonth('2027-03-04'), null);
  assert.equal(checkinMonth('2027-03-06'), null);
});

test('the late check-in email asks to plan the new month', () => {
  const late = checkinEmail('Ana', 'December', 'January', 2026, 'https://stop', 'en', true);
  assert.equal(late.subject, 'Time to plan January');
  assert.ok(late.html.includes('December is over'));
  assert.ok(!late.html.includes('$'));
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

test('wins in words, with goal names', () => {
  const names = { g1: 'Vacation' };
  assert.equal(winWords('goal-g1-50', names)?.title, 'Halfway to Vacation');
  assert.equal(winWords('goal-g1-100', names)?.title, 'Vacation reached');
  assert.equal(winWords('goal-g1-25', names)?.title, 'Vacation: 25% there');
  assert.equal(winWords('goal-gone-100', {})?.title, 'your goal reached');
  assert.equal(winWords('streak-7', {})?.title, '7-day streak');
  assert.equal(winWords('checkin-1', {})?.title, 'First check-in');
  assert.equal(winWords('checkin-3', {})?.line, '3 monthly check-ins in a row.');
  assert.equal(winWords('debt-free', {})?.weight, 3);
  assert.equal(winWords('best-month-2026-11', {})?.line, 'November 2026 was your best month yet.');
  assert.equal(winWords('under-plan-2026-10', {})?.title, 'Under plan');
  assert.equal(winWords('something-else', {}), null);
  assert.equal(winWords('best-month-2026-13', {}), null);
});

test('only badges new in this save count', () => {
  assert.deepEqual(newWinIds({ a: '1' }, { a: '1', b: '2' }), ['b']);
  assert.deepEqual(newWinIds(undefined, { a: '1' }), ['a']);
  assert.deepEqual(newWinIds({ a: '1' }, { a: '1' }), []);
  assert.deepEqual(newWinIds({}, null), []);
});

test('the kudos email leads with the biggest win, with no amounts', () => {
  const streak = winWords('streak-7', {})!;
  const goal = winWords('goal-g1-100', { g1: '<Trip>' })!;
  const email = winsEmail('Ana', [streak, goal], 2026, 'https://stop/wins');
  assert.equal(email.subject, 'Kudos! <Trip> reached');
  assert.ok(email.html.includes('Way to go, Ana!'));
  assert.ok(email.html.includes('&lt;Trip&gt;'));
  assert.ok(!email.html.includes('<Trip>'));
  assert.ok(email.html.includes('2 new wins'));
  assert.ok(email.html.includes('Stop wins emails'));
  assert.ok(!email.html.includes('$'));
  const two = winsEmail('', [streak, winWords('checkin-1', {})!], 2026, 'https://stop/wins');
  assert.equal(two.subject, 'Kudos! 2 new wins');
  assert.equal(winsEmail('', [streak], 2026, 'x').subject, 'Kudos! 7-day streak');
});

test('tells the partner and the owner calmly when Couple ends', () => {
  assert.equal(shortDate('2026-12-26'), 'Dec 26');
  const partner = coupleEndedPartnerEmail('Sam', '<Alex>', '2026-12-26', 2026);
  assert.equal(partner.subject, '<Alex>’s MonthFin Pro Couple plan has ended');
  assert.match(partner.html, /&lt;Alex&gt;/);
  assert.match(partner.text, /until Dec 26/);
  assert.doesNotMatch(partner.text, /\$/);
  const owner = coupleEndedOwnerEmail('Alex', '', '2027-01-02', 2026);
  assert.equal(owner.subject, 'Your MonthFin Pro Couple plan has ended');
  assert.match(owner.text, /Your partner keeps MonthFin Pro and your shared budget until Jan 2/);
});

test('sums up yesterday for the admins, with what needs a look', () => {
  const numbers = {
    dayLabel: 'Tuesday, December 22',
    newPeople: 1,
    people: 40,
    onboarded: 2,
    active: 12,
    coachQuestions: 9,
    coachCost: 0.0412,
    coachFailures: 0,
    emailsSent: 1234,
    emailsFailed: 1,
    unsubscribed: 0,
    serverErrors: 2,
    bounced: 1,
    complained: 0,
    newFeedback: 3,
    problems: [] as string[],
  };
  const calm = adminDigestEmail(numbers, 2026);
  assert.equal(calm.subject, 'MonthFin yesterday: 1 sign-up, 9 Coach questions');
  assert.match(calm.text, /New people: 1 \(40 in all\)/);
  assert.match(calm.text, /about \$0\.04/);
  assert.match(calm.text, /1,234 sent/);
  assert.match(calm.text, /Every scheduled job ran on time/);
  assert.match(calm.html, new RegExp(ADMIN_URL));
  const worried = adminDigestEmail({ ...numbers, problems: ['Payday emails: <late>'] }, 2026);
  assert.match(worried.text, /Needs a look/);
  assert.match(worried.html, /&lt;late&gt;/);
});

test('sends admin alerts as one email', () => {
  assert.equal(
    adminAlertEmail(['Coach is costly.'], 2026).subject,
    'MonthFin alert: Coach is costly.',
  );
  const many = adminAlertEmail(['One.', 'Two.'], 2026);
  assert.equal(many.subject, 'MonthFin: 2 alerts');
  assert.match(many.text, /- One\.\n- Two\./);
});

test('reads Resend webhooks: signature, bounces and spam reports', () => {
  const secret = 'whsec_' + Buffer.from('a test secret').toString('base64');
  const body = '{"type":"email.bounced"}';
  const now = 1_800_000_000_000;
  const timestamp = String(now / 1000);
  const signature = createHmac('sha256', Buffer.from('a test secret'))
    .update(`msg_1.${timestamp}.${body}`)
    .digest('base64');
  const input = { secret, id: 'msg_1', timestamp, body, nowMs: now };
  assert.equal(webhookSignatureValid({ ...input, signatures: `v1,${signature}` }), true);
  assert.equal(webhookSignatureValid({ ...input, signatures: `v1,abc v1,${signature}` }), true);
  assert.equal(webhookSignatureValid({ ...input, signatures: 'v1,abc' }), false);
  assert.equal(webhookSignatureValid({ ...input, signatures: `v2,${signature}` }), false);
  assert.equal(
    webhookSignatureValid({ ...input, body: '{}', signatures: `v1,${signature}` }),
    false,
  );
  assert.equal(
    webhookSignatureValid({ ...input, nowMs: now + 6 * 60 * 1000, signatures: `v1,${signature}` }),
    false,
  );
  assert.equal(webhookSignatureValid({ ...input, id: '', signatures: `v1,${signature}` }), false);

  assert.deepEqual(
    webhookBlock({
      type: 'email.bounced',
      data: { to: [' Sam@Example.com '], bounce: { type: 'Permanent' } },
    }),
    { reason: 'bounced', emails: ['sam@example.com'] },
  );
  assert.equal(
    webhookBlock({
      type: 'email.bounced',
      data: { to: ['a@b.co'], bounce: { type: 'Transient' } },
    }),
    null,
  );
  assert.deepEqual(webhookBlock({ type: 'email.complained', data: { to: ['a@b.co'] } }), {
    reason: 'complained',
    emails: ['a@b.co'],
  });
  assert.equal(webhookBlock({ type: 'email.delivered', data: { to: ['a@b.co'] } }), null);
  assert.equal(webhookBlock({ type: 'email.complained', data: { to: [] } }), null);
  assert.equal(webhookBlock(null), null);
  assert.equal(emailBlockKey(' A@B.co'), emailBlockKey('a@b.co'));
  assert.equal(emailBlockKey('a@b.co').length, 64);
});

test('feedback reply: cleans the typed text', () => {
  assert.equal(cleanReply('  Thanks!\r\n '), 'Thanks!');
  assert.equal(cleanReply('   '), null);
  assert.equal(cleanReply(42), null);
  assert.equal(cleanReply('x'.repeat(4001)), null);
  assert.equal(cleanReply('x'.repeat(4000))?.length, 4000);
});

test('feedback reply: paragraphs, escaped text and the quoted message', () => {
  const email = feedbackReplyEmail(
    {
      name: 'Ana',
      reply: 'Thanks <b>a lot</b>!\nFixed.\n\nSee you',
      original: 'Chart is wrong',
      sentOn: '2026-12-23',
    },
    2026,
  );
  assert.equal(email.subject, 'Re: your message to MonthFin');
  assert.match(email.html, /Hi Ana,/);
  assert.match(email.html, /Thanks &lt;b&gt;a lot&lt;\/b&gt;!<br>Fixed\./);
  assert.match(email.html, /You wrote on Dec 23:/);
  assert.match(email.html, /The MonthFin team/);
  assert.match(email.text, /> Chart is wrong/);
  assert.doesNotMatch(email.html, /<b>a lot/);
});

test('feedback reply: French, and without a date or name', () => {
  const email = feedbackReplyEmail(
    { name: '', reply: 'Merci', original: 'Bug', sentOn: null },
    2026,
    'fr',
  );
  assert.equal(email.subject, 'Re\u00a0: votre message à MonthFin');
  assert.match(email.text, /Vous avez écrit\u00a0:/);
  assert.match(email.text, /L’équipe MonthFin/);
});

import { adminFeedbackEmail } from './email';

test('new feedback email: the kind and the count, never the message', () => {
  const email = adminFeedbackEmail('idea', 3, 2026);
  assert.equal(email.subject, 'New feedback: An idea');
  assert.match(email.text, /3 messages are waiting/);
  assert.match(email.html, /admin\.monthfin\.com\/inbox/);
  assert.match(adminFeedbackEmail('other', 1, 2026).text, /only one waiting/);
});

import { giftEndedEmail, planGivenEmail } from './email';

test('a plan the team gave: what it is and until when, in both languages', () => {
  const given = planGivenEmail('Ana', 'basic', '2027-03-26', 2026);
  assert.equal(given.subject, 'You’ve got MonthFin Essential, on us');
  assert.match(given.text, /Hi Ana,/);
  assert.match(given.text, /until March 26, 2027/);
  assert.doesNotMatch(given.text, /partner/);
  assert.match(planGivenEmail('Ana', 'couple', '2027-03-26', 2026).text, /partner joins/);
  const fr = planGivenEmail('Ana', 'single', '2027-03-26', 2026, 'fr');
  assert.equal(fr.subject, 'MonthFin vous offre MonthFin Pro Single');
  assert.match(fr.text, /jusqu’au 26 mars 2027/);
  assert.doesNotMatch(given.text + fr.text, /\$/);
});

test('a given plan that ended', () => {
  const ended = giftEndedEmail('', 'couple', 2026);
  assert.equal(ended.subject, 'Your MonthFin Pro Couple gift has ended');
  assert.match(ended.text, /Everything you logged is still there/);
  assert.match(giftEndedEmail('Ana', 'basic', 2026, 'fr').subject, /cadeau MonthFin Essential/);
});

test('payday and check-in emails get Open MonthFin only with a link to open', () => {
  const plain = paydayEmail('Ana', 2026, 'https://stop/payday');
  assert.ok(!plain.html.includes('>Open MonthFin</a>'));
  assert.ok(!plain.html.includes('monthfin.app'));
  const payday = paydayEmail('Ana', 2026, 'https://stop/payday', 'en', `${APP_LINK}/paychecks`);
  assert.ok(payday.html.includes('>Open MonthFin</a>'));
  assert.ok(payday.html.includes('https://monthfin.app/paychecks'));
  assert.ok(payday.text.includes('https://monthfin.app/paychecks'));
  const checkin = checkinEmail(
    'Ana',
    'décembre',
    'janvier',
    2026,
    'https://stop/checkin',
    'fr',
    true,
    `${APP_LINK}/checkin`,
  );
  assert.ok(checkin.html.includes('>Ouvrir MonthFin</a>'));
  assert.ok(checkin.html.includes('https://monthfin.app/checkin'));
  assert.ok(
    !checkinEmail('Ana', 'December', 'January', 2026, 'x').html.includes('>Open MonthFin</a>'),
  );
});

test('only phones that open monthfin.app links get the button', () => {
  assert.equal(versionAtLeast('1.1.0', '1.1.0'), true);
  assert.equal(versionAtLeast('1.10.0', '1.1.0'), true);
  assert.equal(versionAtLeast('2', '1.1.0'), true);
  assert.equal(versionAtLeast('1.0.9', '1.1.0'), false);
  assert.equal(versionAtLeast('1.1', '1.1.0'), true);
  assert.equal(versionAtLeast('beta', '1.1.0'), false);
  assert.equal(opensAppLinks({ platform: 'ios', app: '1.1.0' }), true);
  assert.equal(opensAppLinks({ platform: 'ios', app: '1.0.0' }), false);
  assert.equal(opensAppLinks({ platform: 'android', app: '1.1.0' }), false);
  assert.equal(opensAppLinks({ platform: 'ios' }), false);
  assert.equal(opensAppLinks(undefined), false);
});

test('welcome and joined emails link into the app only when the phone can open it', () => {
  assert.ok(!welcomeEmail('Ana', false, 2026).html.includes('monthfin.app'));
  const welcome = welcomeEmail('Ana', false, 2026, 'en', `${APP_LINK}/`);
  assert.ok(welcome.html.includes('>Open MonthFin</a>'));
  assert.ok(welcome.text.includes('https://monthfin.app/'));
  assert.ok(!memberJoinedEmail('Ana', 'Bo', 'Home', 2026).html.includes('monthfin.app'));
  const joined = memberJoinedEmail('Ana', 'Bo', 'Home', 2026, 'fr', `${APP_LINK}/household`);
  assert.ok(joined.html.includes('>Voir les membres du foyer</a>'));
  assert.ok(joined.html.includes('https://monthfin.app/household'));
});
