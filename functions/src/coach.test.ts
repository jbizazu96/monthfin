import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

import {
  checkLink,
  COACH_PAGES,
  coachModel,
  coachThinking,
  looksGarbled,
  retryModel,
  coachRequest,
  COACH_MAX_TOKENS,
  COACH_MAX_TOKENS_THINKING,
  COACH_MODEL_LIST,
  COACH_MODELS,
  coachModelInfo,
  COACH_SUMMARY_MAX_CHARS,
  chatCutoffMs,
  COACH_CHAT_DAYS,
  asCoachState,
  askCoachInput,
  checkChart,
  claudeMessages,
  coachReply,
  coachDayKey,
  COACH_DAILY_LIMIT,
  COACH_FREE_QUESTIONS,
  COACH_LIMITS,
  COACH_SYSTEM_PROMPT,
  COACH_PRO_QUESTIONS,
  questionsLeft,
  refundQuestion,
  reserveQuestion,
  summaryAmounts,
  summaryBlock,
  threadTitle,
  type CoachLimits,
  type CoachState,
} from './coach';
import { GUIDES } from './guides.gen';

const ALL: CoachLimits = { paywall: true, dailyCap: true };
const NONE: CoachLimits = { paywall: false, dailyCap: false };
const CAP_ONLY: CoachLimits = { paywall: false, dailyCap: true };
const free: CoachState = { plan: 'free', freeUsed: 0, freeMonth: '', dayKey: '', dayCount: 0 };
const pro: CoachState = {
  plan: 'pro',
  freeUsed: 3,
  freeMonth: '2026-12',
  dayKey: '2026-12-18',
  dayCount: 0,
};

test('reads saved counters, with safe defaults', () => {
  assert.deepEqual(asCoachState(undefined), free);
  assert.deepEqual(
    asCoachState({
      plan: 'pro',
      freeUsed: 2.7,
      freeMonth: '2026-12',
      dayKey: '2026-12-18',
      dayCount: -4,
    }),
    { plan: 'pro', freeUsed: 2, freeMonth: '2026-12', dayKey: '2026-12-18', dayCount: 0 },
  );
  assert.equal(asCoachState({ plan: 'gold' }).plan, 'free');
});

test('the day is the date where the person is', () => {
  const noonUtc = Date.UTC(2026, 11, 18, 3, 0); // Dec 18, 03:00 UTC
  assert.equal(coachDayKey(noonUtc, 'America/Chicago'), '2026-12-17');
  assert.equal(coachDayKey(noonUtc, 'Europe/Paris'), '2026-12-18');
  assert.equal(coachDayKey(noonUtc, 'Not/AZone'), '2026-12-17');
});

test('plan questions count to the limit, then the paywall when limits are on', () => {
  const THREE = { limit: 3, period: 'month' as const };
  let state = free;
  for (let i = 0; i < 3; i++) {
    const r = reserveQuestion(state, '2026-12-18', ALL, COACH_DAILY_LIMIT, THREE);
    assert.ok(r.ok);
    state = r.state;
  }
  assert.equal(state.freeUsed, 3);
  assert.equal(state.dayCount, 3);
  assert.deepEqual(reserveQuestion(state, '2026-12-18', ALL, COACH_DAILY_LIMIT, THREE), {
    ok: false,
    stop: 'paywall',
  });
  assert.equal(state.freeMonth, '2026-12');
});

test('a new month brings the questions back', () => {
  const used = {
    ...free,
    freeUsed: COACH_FREE_QUESTIONS,
    freeMonth: '2026-12',
    dayKey: '2026-12-31',
    dayCount: 3,
  };
  assert.deepEqual(reserveQuestion(used, '2026-12-31', ALL), { ok: false, stop: 'paywall' });
  const r = reserveQuestion(used, '2027-01-01', ALL);
  assert.ok(r.ok);
  assert.equal(r.state.freeUsed, 1);
  assert.equal(r.state.freeMonth, '2027-01');
  assert.equal(questionsLeft(used, '2027-01-01').freeLeft, COACH_FREE_QUESTIONS);
  // Counters saved before monthly free questions (no month) start fresh.
  assert.equal(
    questionsLeft({ ...free, freeUsed: 3 }, '2026-12-18').freeLeft,
    COACH_FREE_QUESTIONS,
  );
  // A refund in a new month doesn't touch last month's count.
  assert.equal(refundQuestion(used, '2027-01-01').freeUsed, COACH_FREE_QUESTIONS);
});

test('with limits off, nobody is stopped but questions still count', () => {
  const state = { ...free, freeUsed: 3, freeMonth: '2026-12' };
  const r = reserveQuestion(state, '2026-12-18', NONE);
  assert.ok(r.ok);
  assert.equal(r.state.freeUsed, 4);
  const busy = { ...pro, dayCount: COACH_DAILY_LIMIT };
  assert.ok(reserveQuestion(busy, '2026-12-18', NONE).ok);
});

test('the daily cap alone stops everyone at 30 a day, free or Pro', () => {
  const day = '2026-12-18';
  const freeFull = {
    ...free,
    freeUsed: 12,
    freeMonth: '2026-12',
    dayKey: day,
    dayCount: COACH_DAILY_LIMIT,
  };
  assert.deepEqual(reserveQuestion(freeFull, day, CAP_ONLY), { ok: false, stop: 'daily-cap' });
  assert.ok(reserveQuestion({ ...freeFull, dayCount: 29 }, day, CAP_ONLY).ok);
  assert.ok(reserveQuestion({ ...free, freeUsed: 12 }, day, CAP_ONLY).ok);
  assert.ok(reserveQuestion(freeFull, '2026-12-19', CAP_ONLY).ok);
});

test('both limits are on now that MonthFin Pro is live', () => {
  assert.deepEqual(COACH_LIMITS, ALL);
});

test('Pro gets 30 a day, and a new day starts at 0', () => {
  const full = { ...pro, dayCount: COACH_DAILY_LIMIT };
  assert.deepEqual(reserveQuestion(full, '2026-12-18', ALL), { ok: false, stop: 'daily-cap' });
  const next = reserveQuestion(full, '2026-12-19', ALL);
  assert.ok(next.ok);
  // Pro counts in its own month ('pro:…'), so moving up from Essential starts again at 0.
  assert.deepEqual(next.state, {
    plan: 'pro',
    freeUsed: 1,
    freeMonth: 'pro:2026-12',
    dayKey: '2026-12-19',
    dayCount: 1,
  });
});

test('Pro gets 120 a month, then the month cap until the 1st', () => {
  const full = { ...pro, freeUsed: COACH_PRO_QUESTIONS, freeMonth: 'pro:2026-12' };
  assert.deepEqual(reserveQuestion(full, '2026-12-18', ALL), { ok: false, stop: 'month-cap' });
  assert.ok(reserveQuestion({ ...full, freeUsed: 119 }, '2026-12-18', ALL).ok);
  // The dashboard's number counts.
  assert.deepEqual(
    reserveQuestion({ ...full, freeUsed: 50 }, '2026-12-18', ALL, 30, undefined, 50),
    { ok: false, stop: 'month-cap' },
  );
  const jan = reserveQuestion(full, '2027-01-01', ALL);
  assert.ok(jan.ok);
  assert.equal(jan.state.freeMonth, 'pro:2027-01');
  assert.equal(questionsLeft(full, '2026-12-18').freeLeft, 0);
  assert.equal(questionsLeft({ ...full, freeUsed: 3 }, '2026-12-18').freeLeft, 117);
  assert.equal(questionsLeft(full, '2026-12-18', undefined, 30, 200).freeLeft, 80);
  assert.equal(refundQuestion(full, '2026-12-18').freeUsed, 119);
  // Back on Essential, its own count starts again.
  assert.equal(
    questionsLeft({ ...full, plan: 'free' }, '2026-12-18').freeLeft,
    COACH_FREE_QUESTIONS,
  );
});

test('a question Coach could not answer is given back', () => {
  const day = '2026-12-18';
  const two = { ...free, freeUsed: 2, freeMonth: '2026-12', dayKey: day, dayCount: 2 };
  assert.deepEqual(refundQuestion(two, day), { ...two, freeUsed: 1, dayCount: 1 });
  assert.deepEqual(refundQuestion({ ...pro, dayCount: 5 }, '2026-12-18').dayCount, 4);
  // A refund after midnight leaves the new day alone.
  assert.equal(refundQuestion({ ...pro, dayCount: 5 }, '2026-12-19').dayCount, 5);
  assert.equal(refundQuestion(free, '').freeUsed, 0);
});

test('questions left for the pill', () => {
  assert.deepEqual(questionsLeft({ ...free, freeUsed: 1, freeMonth: '2026-12' }, '2026-12-18'), {
    plan: 'free',
    freeLeft: COACH_FREE_QUESTIONS - 1,
    todayLeft: COACH_DAILY_LIMIT,
  });
  assert.deepEqual(questionsLeft({ ...pro, dayCount: 3 }, '2026-12-18').todayLeft, 27);
  assert.equal(
    questionsLeft({ ...free, freeUsed: 99, freeMonth: '2026-12' }, '2026-12-18').freeLeft,
    0,
  );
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
    !askCoachInput.safeParse({
      question: 'q',
      summary: 'x'.repeat(COACH_SUMMARY_MAX_CHARS + 1),
      timeZone: 'x',
    }).success,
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

const summary = [
  'This month: income $4,200, spending $3,050.',
  '- Food: $612 of $500 plan ($112 over)',
  '- Gas: $180 of $200 plan',
  '- Nov 2026: income $4,000, spending $3,900, saved $0, left over -$80',
  '- Car loan: $12,400.50 at 4.9%',
].join('\n');

test('amounts are read from the summary, in whole dollars', () => {
  const found = summaryAmounts(summary);
  for (const n of [0, 4200, 3050, 612, 500, 112, 180, 200, -80, 12401])
    assert.ok(found.has(n), `${n}`);
  assert.ok(!found.has(4.9));
});

test('a chart with numbers from the summary is kept, in cents', () => {
  const chart = checkChart(
    {
      kind: 'bar',
      title: '  Spending vs plan ',
      bars: [
        { label: 'Food', amount: 612, plan: 500 },
        { label: 'Gas', amount: 180.4, plan: 200 },
        { label: 'Fun', amount: 0, plan: null },
        { label: 'Nov', amount: -80, plan: 0 },
      ],
    },
    summary,
  );
  assert.deepEqual(chart, {
    kind: 'bar',
    title: 'Spending vs plan',
    bars: [
      { label: 'Food', amountCents: 61200, planCents: 50000 },
      { label: 'Gas', amountCents: 18000, planCents: 20000 },
      { label: 'Fun', amountCents: 0, planCents: null },
      { label: 'Nov', amountCents: -8000, planCents: null },
    ],
  });
});

test('a chart with a made-up number, no bars, too many bars or a blank label is dropped', () => {
  const bar = { label: 'Food', amount: 612, plan: 500 };
  assert.equal(checkChart(null, summary), null);
  assert.equal(
    checkChart({ kind: 'bar', title: 'x', bars: [{ ...bar, amount: 999 }] }, summary),
    null,
  );
  assert.equal(
    checkChart({ kind: 'bar', title: 'x', bars: [{ ...bar, plan: 450 }] }, summary),
    null,
  );
  assert.equal(
    checkChart({ kind: 'bar', title: 'x', bars: [{ ...bar, amount: NaN }] }, summary),
    null,
  );
  assert.equal(checkChart({ kind: 'bar', title: 'x', bars: [] }, summary), null);
  assert.equal(checkChart({ kind: 'bar', title: 'x', bars: Array(9).fill(bar) }, summary), null);
  assert.equal(
    checkChart({ kind: 'bar', title: 'x', bars: [{ ...bar, label: '  ' }] }, summary),
    null,
  );
});

test('long chart titles and labels are cut, and an empty title gets a default', () => {
  const chart = checkChart(
    {
      kind: 'bar',
      title: ' ',
      bars: [{ label: 'A very long category name indeed', amount: 612, plan: null }],
    },
    summary,
  );
  assert.equal(chart?.title, 'Your numbers');
  assert.equal(chart?.bars[0].label.length, 24);
});

test('the reply schema takes an answer with or without a chart', () => {
  assert.ok(coachReply.safeParse({ answer: 'Hi', chart: null, link: null }).success);
  assert.ok(
    coachReply.safeParse({
      answer: 'Hi',
      chart: { kind: 'pie', title: 't', bars: [{ label: 'Food', amount: 1, plan: null }] },
      link: null,
    }).success,
  );
  assert.ok(!coachReply.safeParse({ answer: 'Hi', chart: null }).success);
});

test('a pie keeps its slices above zero, without plans, and needs two of them', () => {
  const pie = checkChart(
    {
      kind: 'pie',
      title: 'Where it went',
      bars: [
        { label: 'Food', amount: 612, plan: 500 },
        { label: 'Gas', amount: 180, plan: null },
        { label: 'Fun', amount: 0, plan: null },
      ],
    },
    summary,
  );
  assert.deepEqual(pie, {
    kind: 'pie',
    title: 'Where it went',
    bars: [
      { label: 'Food', amountCents: 61200, planCents: null },
      { label: 'Gas', amountCents: 18000, planCents: null },
    ],
  });
  const one = { label: 'Food', amount: 612, plan: null };
  assert.equal(checkChart({ kind: 'pie', title: 'x', bars: [one] }, summary), null);
  assert.equal(
    checkChart(
      { kind: 'pie', title: 'x', bars: [one, { label: 'Nov', amount: -80, plan: null }] },
      summary,
    ),
    null,
  );
});

test('chats unused for 30 days are deleted', () => {
  assert.equal(COACH_CHAT_DAYS, 30);
  const now = Date.UTC(2026, 11, 31);
  assert.equal(chatCutoffMs(now), Date.UTC(2026, 11, 1));
});

test('thinking is turned off the way each model accepts', () => {
  assert.deepEqual(coachThinking('claude-haiku-5-5'), { type: 'disabled' });
  assert.deepEqual(coachThinking('claude-sonnet-5-5'), { type: 'between_tools' });
});

test('Pro asks Sonnet, free questions ask Haiku', () => {
  assert.equal(coachModel(true), 'claude-sonnet-5-5');
  assert.equal(coachModel(false), 'claude-haiku-5-5');
});

test('garbled accents are caught, real French and English are not', () => {
  assert.equal(looksGarbled('Deux catÃĐgories dÃĐpassent'), true);
  assert.equal(looksGarbled('Ã©tÃ©'), true);
  assert.equal(looksGarbled('Voici vos dĂ©penses de dĂ©cembre'), true);
  assert.equal(looksGarbled('lâ€™argent'), true);
  assert.equal(looksGarbled('Vos mois à 3 paies « Tendances » : où, Ça, Élevé, ÂGE, naïf'), false);
  assert.equal(
    looksGarbled('Deux catégories dépassent leur budget : 1 632 $ à côté, déjà, Noël'),
    false,
  );
  assert.equal(looksGarbled("You're $134 over on Eating out."), false);
});

test('a garbled answer is asked again of Haiku', () => {
  assert.equal(retryModel('claude-sonnet-5-5'), 'claude-haiku-5-5');
  assert.equal(retryModel('claude-haiku-5-5'), 'claude-haiku-5-5');
  assert.equal(retryModel('claude-opus-5-5'), 'claude-haiku-5-5');
});

test('links: only pages on the list, never with a chart', () => {
  assert.deepEqual(checkLink('emergency-fund', false), {
    id: 'emergency-fund',
    kind: 'guide',
    title: 'How to build an emergency fund',
    url: 'https://www.monthfin.com/guides/emergency-fund',
  });
  assert.equal(checkLink('privacy', false)?.url, 'https://www.monthfin.com/privacy');
  assert.equal(checkLink('help', false)?.kind, 'help');
  assert.equal(checkLink('emergency-fund', true), null);
  assert.equal(checkLink('https://evil.example', false), null);
  assert.equal(checkLink(null, false), null);
  for (const page of COACH_PAGES) assert.ok(page.url.startsWith('https://www.monthfin.com/'));
});

test('links: the reply format allows only known ids', () => {
  const base = { answer: 'Hi', chart: null };
  assert.ok(coachReply.safeParse({ ...base, link: 'emergency-fund' }).success);
  assert.ok(coachReply.safeParse({ ...base, link: null }).success);
  assert.ok(!coachReply.safeParse({ ...base, link: 'somewhere-else' }).success);
});

test('links: every page is in the instructions', () => {
  for (const page of COACH_PAGES)
    assert.ok(COACH_SYSTEM_PROMPT.includes(`  - ${page.id}: `), page.id);
});

test('links: the guide list matches docs/guides (run node scripts/build-site.mjs)', () => {
  const dir = join(__dirname, '../../docs/guides');
  const files = readdirSync(dir).filter((f) => f.endsWith('.md'));
  assert.deepEqual(
    GUIDES.map((g) => g.slug).sort(),
    files.map((f) => f.replace(/\.md$/, '')).sort(),
  );
  for (const g of GUIDES) {
    const header = readFileSync(join(dir, `${g.slug}.md`), 'utf8').split('\n---\n')[0];
    assert.ok(header.includes(`card: ${g.card}`), g.slug);
    assert.ok(header.includes(`description: ${g.description}`), g.slug);
  }
});

test("a chart may use the person's own numbers, and an even saving plan to them", () => {
  const asked = ['If I want to buy a sofa for 900, chart saving for 4 months'];
  const months = (amounts: number[]) =>
    amounts.map((amount, i) => ({ label: `M${i + 1}`, amount, plan: null }));
  // From $0 to the price they wrote: $225, $450, $675, $900.
  const plan = checkChart(
    { kind: 'bar', title: 'Sofa fund', bars: months([225, 450, 675, 900]) },
    summary,
    asked,
  );
  assert.deepEqual(
    plan?.bars.map((b) => b.amountCents),
    [22500, 45000, 67500, 90000],
  );
  // Rounded steps are fine (900 / 7 is not whole).
  assert.ok(
    checkChart(
      { kind: 'bar', title: 'x', bars: months([129, 257, 386, 514, 643, 771, 900]) },
      summary,
      asked,
    ),
  );
  // Starting from a known amount ($612 is in the summary) up to $900.
  assert.ok(
    checkChart({ kind: 'bar', title: 'x', bars: months([612, 708, 804, 900]) }, summary, asked),
  );
  // Not even, not ending at a known amount, or without the person's number: dropped.
  assert.equal(
    checkChart({ kind: 'bar', title: 'x', bars: months([200, 450, 675, 900]) }, summary, asked),
    null,
  );
  assert.equal(
    checkChart({ kind: 'bar', title: 'x', bars: months([250, 500, 750, 1000]) }, summary, asked),
    null,
  );
  assert.equal(
    checkChart({ kind: 'bar', title: 'x', bars: months([225, 450, 675, 900]) }, summary),
    null,
  );
  // Going down is not a saving plan.
  assert.equal(
    checkChart({ kind: 'bar', title: 'x', bars: months([900, 675, 450, 225]) }, summary, asked),
    null,
  );
  // A plain chart of their own numbers: saved now ($612, summary) against the price (900).
  assert.ok(
    checkChart(
      {
        kind: 'bar',
        title: 'x',
        bars: [
          { label: 'Price', amount: 900, plan: null },
          { label: 'Saved', amount: 612, plan: null },
        ],
      },
      summary,
      asked,
    ),
  );
});

import { notesBlock, sampleSummary, reserveQuestion as reserveWithLimit } from './coach';

test('a lower daily limit from the dashboard stops questions sooner', () => {
  const state = {
    plan: 'free' as const,
    freeUsed: 0,
    freeMonth: '',
    dayKey: '2026-12-23',
    dayCount: 10,
  };
  const limits = { paywall: false, dailyCap: true };
  assert.deepEqual(reserveWithLimit(state, '2026-12-23', limits, 10), {
    ok: false,
    stop: 'daily-cap',
  });
  assert.equal(reserveWithLimit(state, '2026-12-23', limits).ok, true);
  assert.equal(reserveWithLimit(state, '2026-12-24', limits, 10).ok, true);
});

test('team notes are marked, and the sample household is dated today', () => {
  assert.equal(
    notesBlock(' Pro launches Jan 5 '),
    '<team_notes>\nPro launches Jan 5\n</team_notes>',
  );
  const sample = sampleSummary(Date.UTC(2026, 11, 23));
  assert.match(sample, /Today is 2026-12-23; December 2026 has 9 days left/);
  assert.ok(sample.length < 3000);
});

import {
  freeKey,
  limitsBlock,
  questionsLeft as leftWith,
  refundQuestion as refundWith,
} from './coach';
import type { CoachState as CoachStateFor } from './coach';

test('free questions can be set per month or per day from the dashboard', () => {
  const fresh = { plan: 'free' as const, freeUsed: 0, freeMonth: '', dayKey: '', dayCount: 0 };
  const limits = { paywall: true, dailyCap: true };
  const daily = { limit: 2, period: 'day' as const };
  assert.equal(freeKey('day', '2026-12-26'), '2026-12-26');
  assert.equal(freeKey('month', '2026-12-26'), '2026-12');

  const one = reserveWithLimit(fresh, '2026-12-26', limits, 30, daily);
  assert.ok(one.ok);
  if (!one.ok) return;
  assert.equal(one.state.freeMonth, '2026-12-26');
  const two = reserveWithLimit(one.state, '2026-12-26', limits, 30, daily);
  assert.ok(two.ok);
  if (!two.ok) return;
  assert.deepEqual(reserveWithLimit(two.state, '2026-12-26', limits, 30, daily), {
    ok: false,
    stop: 'paywall',
  });
  // The next day they come back.
  assert.ok(reserveWithLimit(two.state, '2026-12-27', limits, 30, daily).ok);
  assert.equal(leftWith(two.state, '2026-12-26', daily).freeLeft, 0);
  assert.equal(leftWith(two.state, '2026-12-27', daily).freeLeft, 2);
  assert.equal(refundWith(two.state, '2026-12-26', 'day').freeUsed, 1);

  // 10 a month: the 4th question still goes through.
  let state: CoachStateFor = fresh;
  for (let i = 0; i < 10; i++) {
    const r = reserveWithLimit(state, '2026-12-26', limits, 30, { limit: 10, period: 'month' });
    assert.ok(r.ok);
    if (r.ok) state = r.state;
  }
  assert.equal(state.freeMonth, '2026-12');
  assert.equal(
    reserveWithLimit(state, '2026-12-27', limits, 30, { limit: 10, period: 'month' }).ok,
    false,
  );
  // Moving from month to day starts again at 0.
  assert.equal(leftWith(state, '2026-12-27', { limit: 3, period: 'day' }).freeLeft, 3);
});

test('Coach is told the free questions as set', () => {
  assert.match(
    limitsBlock({ limit: 10, period: 'day' }, 30),
    /MonthFin Essential: 10 Coach questions a day/,
  );
  assert.match(
    limitsBlock({ limit: 1, period: 'month' }, 30),
    /MonthFin Essential: 1 Coach question a month/,
  );
  assert.match(
    limitsBlock({ limit: 30, period: 'month' }, 30),
    /MonthFin Pro: 120 Coach questions a month/,
  );
  assert.match(
    limitsBlock({ limit: 30, period: 'month' }, 20, 90),
    /MonthFin Pro: 90 .* at most 20 a day/,
  );
});

test('every Claude model on the dashboard gets settings it accepts', () => {
  // Models that always think: no thinking setting, more room for the answer.
  for (const id of ['claude-opus-5-5', 'claude-fable-5-2', 'claude-fable-5-1', 'claude-fable-5']) {
    const r = coachRequest(id);
    assert.equal(r.thinking, undefined, id);
    assert.equal(r.max_tokens, COACH_MAX_TOKENS_THINKING);
    assert.equal(r.effort, true);
  }
  assert.deepEqual(coachRequest('claude-sonnet-5-5').thinking, { type: 'between_tools' });
  assert.deepEqual(coachRequest('claude-opus-4-6').thinking, { type: 'disabled' });
  // Claude Haiku 4.5 takes neither thinking nor effort.
  assert.deepEqual(coachRequest('claude-haiku-4-5'), {
    max_tokens: COACH_MAX_TOKENS,
    effort: false,
  });
  const ids = COACH_MODEL_LIST.map((m) => m.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes(COACH_MODELS.free) && ids.includes(COACH_MODELS.pro));
  assert.equal(coachModel(true, { free: 'a', pro: 'b' }), 'b');
  assert.equal(coachModelInfo('gpt-5'), null);
});
