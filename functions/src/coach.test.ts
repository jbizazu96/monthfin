import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  asCoachState,
  askCoachInput,
  claudeMessages,
  coachDayKey,
  COACH_DAILY_LIMIT,
  COACH_FREE_QUESTIONS,
  COACH_SYSTEM_PROMPT,
  questionsLeft,
  refundQuestion,
  reserveQuestion,
  summaryBlock,
  threadTitle,
  type CoachState,
} from './coach';

const free: CoachState = { plan: 'free', freeUsed: 0, dayKey: '', dayCount: 0 };
const pro: CoachState = { plan: 'pro', freeUsed: 3, dayKey: '2026-12-18', dayCount: 0 };

test('reads saved counters, with safe defaults', () => {
  assert.deepEqual(asCoachState(undefined), free);
  assert.deepEqual(
    asCoachState({ plan: 'pro', freeUsed: 2.7, dayKey: '2026-12-18', dayCount: -4 }),
    { plan: 'pro', freeUsed: 2, dayKey: '2026-12-18', dayCount: 0 },
  );
  assert.equal(asCoachState({ plan: 'gold' }).plan, 'free');
});

test('the day is the date where the person is', () => {
  const noonUtc = Date.UTC(2026, 11, 18, 3, 0); // Dec 18, 03:00 UTC
  assert.equal(coachDayKey(noonUtc, 'America/Chicago'), '2026-12-17');
  assert.equal(coachDayKey(noonUtc, 'Europe/Paris'), '2026-12-18');
  assert.equal(coachDayKey(noonUtc, 'Not/AZone'), '2026-12-17');
});

test('free questions count to 3, then the paywall when limits are on', () => {
  let state = free;
  for (let i = 0; i < COACH_FREE_QUESTIONS; i++) {
    const r = reserveQuestion(state, '2026-12-18', true);
    assert.ok(r.ok);
    state = r.state;
  }
  assert.equal(state.freeUsed, 3);
  assert.equal(state.dayCount, 3);
  assert.deepEqual(reserveQuestion(state, '2026-12-18', true), { ok: false, stop: 'paywall' });
});

test('with limits off, nobody is stopped but questions still count', () => {
  const state = { ...free, freeUsed: 3 };
  const r = reserveQuestion(state, '2026-12-18', false);
  assert.ok(r.ok);
  assert.equal(r.state.freeUsed, 4);
  const busy = { ...pro, dayCount: COACH_DAILY_LIMIT };
  assert.ok(reserveQuestion(busy, '2026-12-18', false).ok);
});

test('Pro gets 30 a day, and a new day starts at 0', () => {
  const full = { ...pro, dayCount: COACH_DAILY_LIMIT };
  assert.deepEqual(reserveQuestion(full, '2026-12-18', true), { ok: false, stop: 'daily-cap' });
  const next = reserveQuestion(full, '2026-12-19', true);
  assert.ok(next.ok);
  assert.deepEqual(next.state, { plan: 'pro', freeUsed: 3, dayKey: '2026-12-19', dayCount: 1 });
});

test('a question Coach could not answer is given back', () => {
  assert.deepEqual(refundQuestion({ ...free, freeUsed: 2, dayKey: 'd', dayCount: 2 }, 'd'), {
    ...free,
    freeUsed: 1,
    dayKey: 'd',
    dayCount: 1,
  });
  assert.deepEqual(refundQuestion({ ...pro, dayCount: 5 }, '2026-12-18').dayCount, 4);
  // A refund after midnight leaves the new day alone.
  assert.equal(refundQuestion({ ...pro, dayCount: 5 }, '2026-12-19').dayCount, 5);
  assert.equal(refundQuestion(free, '').freeUsed, 0);
});

test('questions left for the pill', () => {
  assert.deepEqual(questionsLeft({ ...free, freeUsed: 1 }, 'd'), {
    plan: 'free',
    freeLeft: 2,
    todayLeft: COACH_DAILY_LIMIT,
  });
  assert.deepEqual(questionsLeft({ ...pro, dayCount: 3 }, '2026-12-18').todayLeft, 27);
  assert.equal(questionsLeft({ ...free, freeUsed: 9 }, 'd').freeLeft, 0);
});

test('input is checked', () => {
  const ok = askCoachInput.safeParse({
    question: '  How am I doing?  ',
    summary: 's',
    timeZone: 'America/Chicago',
  });
  assert.ok(ok.success);
  assert.equal(ok.data.question, 'How am I doing?');
  assert.ok(!askCoachInput.safeParse({ question: '   ', summary: '', timeZone: 'x' }).success);
  assert.ok(
    !askCoachInput.safeParse({ question: 'x'.repeat(501), summary: '', timeZone: 'x' }).success,
  );
  assert.ok(
    !askCoachInput.safeParse({ question: 'q', summary: 'x'.repeat(2001), timeZone: 'x' }).success,
  );
  assert.ok(
    !askCoachInput.safeParse({ threadId: '../x', question: 'q', summary: '', timeZone: 'x' })
      .success,
  );
});

test('thread titles are one short line', () => {
  assert.equal(threadTitle('  How am I\n doing?  '), 'How am I doing?');
  assert.equal(threadTitle('x'.repeat(80)).length, 60);
});

test('the chat history becomes alternating messages ending with the question', () => {
  assert.deepEqual(
    claudeMessages(
      [
        { role: 'coach', text: 'orphan answer' },
        { role: 'user', text: 'a' },
        { role: 'user', text: 'b' },
        { role: 'coach', text: 'c' },
      ],
      'd',
    ),
    [
      { role: 'user', content: 'a\n\nb' },
      { role: 'assistant', content: 'c' },
      { role: 'user', content: 'd' },
    ],
  );
  assert.deepEqual(claudeMessages([], 'q'), [{ role: 'user', content: 'q' }]);
});

test('the summary is wrapped as data', () => {
  assert.equal(summaryBlock(' totals '), '<household_summary>\ntotals\n</household_summary>');
  assert.match(summaryBlock(''), /No summary was sent/);
});

test('the system prompt is long enough to be cached (512+ tokens)', () => {
  // About 4 characters a token for English; aim well above the minimum.
  assert.ok(COACH_SYSTEM_PROMPT.length > 3000, `${COACH_SYSTEM_PROMPT.length} characters`);
});
