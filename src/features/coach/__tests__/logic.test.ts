import type { CoachLink, CoachState } from '@/types';

import { COACH_FREE_DEFAULT, setCoachFreeRule } from '@/lib/coach';
import {
  linkTarget,
  activityQuestions,
  answerNote,
  canSend,
  chartColumns,
  coachLimit,
  coachProblem,
  coachSubtitle,
  freeBackText,
  freeRuleText,
  withPlan,
  donutPath,
  mostOverCategory,
  pieSlices,
  pillText,
  problemText,
  questionsLeft,
  shortMoney,
  suggestions,
  threadSubtitle,
  chatDaysLeft,
  deletesIn,
  typedText,
  typingStep,
  TYPE_MAX_MS,
  isFirstWelcome,
  welcomeTexts,
} from '../logic';

const today = '2026-12-17';
// These tests count with 3 questions a month (MonthFin Essential's default is 30, set on the
// dashboard), so the numbers stay small.
const THREE = { limit: 3, period: 'month' as const };
beforeEach(() => setCoachFreeRule(THREE));
afterAll(() => setCoachFreeRule(COACH_FREE_DEFAULT));

const free = (freeUsed: number): CoachState => ({
  plan: 'free',
  freeUsed,
  freeMonth: '2026-12',
  dayKey: today,
  dayCount: freeUsed,
});
const pro = (dayCount: number, dayKey = today): CoachState => ({
  plan: 'pro',
  freeUsed: 3,
  freeMonth: '2026-12',
  dayKey,
  dayCount,
});

describe('questions left', () => {
  it('starts with 3 free and 30 today', () => {
    expect(questionsLeft(null, today)).toEqual({ freeLeft: 3, todayLeft: 30 });
  });
  it('counts only today for Pro', () => {
    expect(questionsLeft(pro(28), today).todayLeft).toBe(2);
    expect(questionsLeft(pro(30, '2026-12-16'), today).todayLeft).toBe(30);
    expect(questionsLeft(free(5), today).freeLeft).toBe(0);
  });
  it('gives 3 new questions each month', () => {
    expect(questionsLeft(free(3), '2027-01-01').freeLeft).toBe(3);
    expect(questionsLeft({ ...free(3), freeMonth: '' }, today).freeLeft).toBe(3);
  });
});

describe('pill and limits', () => {
  const ALL = { paywall: true, dailyCap: true };
  const NONE = { paywall: false, dailyCap: false };
  const CAP_ONLY = { paywall: false, dailyCap: true };

  it('shows nothing and stops nobody while limits are off', () => {
    expect(pillText(free(30), today, NONE)).toBeNull();
    expect(coachLimit(free(30), today, NONE)).toBeNull();
  });
  it('counts down questions', () => {
    expect(pillText(null, today, ALL)).toBe('3 questions left this month');
    expect(pillText(free(2), today, ALL)).toBe('1 question left this month');
    expect(pillText(free(3), today, ALL)).toBe('No questions left this month');
    expect(coachLimit(free(2), today, ALL)).toBeNull();
    expect(coachLimit(free(3), today, ALL)).toBe('paywall');
  });
  it('shows Pro questions left this month, the month cap and the daily cap', () => {
    // Pro counts in its own month ('pro:…'): the Essential count above doesn't carry over.
    expect(pillText(pro(3), today, ALL)).toBe('MonthFin Pro · 120 left this month');
    const used = (n: number): CoachState => ({ ...pro(3), freeUsed: n, freeMonth: 'pro:2026-12' });
    expect(pillText(used(3), today, ALL)).toBe('MonthFin Pro · 117 left this month');
    expect(pillText(used(120), today, ALL)).toBe('MonthFin Pro · back on the 1st');
    expect(coachLimit(used(119), today, ALL)).toBeNull();
    expect(coachLimit(used(120), today, ALL)).toBe('month-cap');
    expect(coachProblem({ status: 'RESOURCE_EXHAUSTED', reason: 'month-cap' })).toBe('month-cap');
    expect(problemText('month-cap')).toBe(
      'That’s all of this month’s questions. They come back on the 1st.',
    );
    expect(pillText(pro(30), today, ALL)).toBe('MonthFin Pro · back at midnight');
    expect(coachLimit(pro(29), today, ALL)).toBeNull();
    expect(coachLimit(pro(30), today, ALL)).toBe('daily-cap');
  });
  it('with only the daily cap, stops everyone at 30 and warns near the end', () => {
    expect(coachLimit(free(29), today, CAP_ONLY)).toBeNull();
    expect(coachLimit(free(30), today, CAP_ONLY)).toBe('daily-cap');
    expect(pillText(free(10), today, CAP_ONLY)).toBeNull();
    expect(pillText(free(25), today, CAP_ONLY)).toBe('5 questions left today');
    expect(pillText(free(29), today, CAP_ONLY)).toBe('1 question left today');
    expect(pillText(free(30), today, CAP_ONLY)).toBe('Back at midnight');
  });
});

it('a question needs words and fits 500 characters', () => {
  expect(canSend('  ')).toBe(false);
  expect(canSend('How are we doing?')).toBe(true);
  expect(canSend('x'.repeat(501))).toBe(false);
});

it('reads what went wrong from askCoach', () => {
  expect(coachProblem(null)).toBe('failed');
  expect(coachProblem({ status: 'OFFLINE' })).toBe('offline');
  expect(coachProblem({ status: 'RESOURCE_EXHAUSTED', reason: 'paywall' })).toBe('paywall');
  expect(coachProblem({ status: 'RESOURCE_EXHAUSTED', reason: 'daily-cap' })).toBe('daily-cap');
  expect(coachProblem({ status: 'NOT_FOUND' })).toBe('deleted');
  expect(coachProblem({ status: 'UNAVAILABLE' })).toBe('failed');
  expect(coachProblem({ status: 'UNAVAILABLE', reason: 'paused' })).toBe('paused');
  expect(problemText('paused')).toBe(
    'Coach is taking a short break. Your entries still save. Try again a little later.',
  );
  expect(problemText('offline')).toBe('Coach needs a connection. Your entries still save offline.');
});

it('names the month', () => {
  expect(coachSubtitle(today)).toBe('Answers from your December numbers');
  expect(answerNote('2026-11')).toBe('Based on your November totals');
});

it('describes a past chat', () => {
  expect(threadSubtitle(new Date(2026, 11, 17, 9), 2, today)).toBe('Today · 2 messages');
  expect(threadSubtitle(new Date(2026, 11, 9), 6, today)).toBe('Dec 9 · 6 messages');
  expect(threadSubtitle(new Date(2025, 10, 14), 1, today)).toBe('Nov 14, 2025 · 1 message');
  expect(threadSubtitle(null, 0, today)).toBe('0 messages');
});

it('finds the category furthest over its plan', () => {
  const categories = [
    { id: 'food', name: 'Food', kind: 'expense' as const },
    { id: 'car', name: 'Car', kind: 'expense' as const },
    { id: 'fun', name: 'Fun', kind: 'expense' as const },
    { id: 'pay', name: 'Paycheck', kind: 'income' as const },
  ];
  const actual = { food: 61200, car: 35000, fun: 9000, pay: 900000 };
  expect(mostOverCategory(categories, actual, { food: 50000, car: 30000, pay: 1 })).toBe('Food');
  expect(mostOverCategory(categories, actual, { food: 70000 })).toBeNull();
});

it('suggests four questions that fit the household', () => {
  expect(suggestions('Food', true)).toEqual(
    expect.arrayContaining([
      'How am I doing this month?',
      'Why am I over on Food?',
      'When will I be debt-free?',
      'Can I afford a $1,200 purchase?',
    ]),
  );
  expect(suggestions(null, false)).toEqual(
    expect.arrayContaining([
      'How am I doing this month?',
      'Where is most of my money going?',
      'How much could I save each month?',
      'Can I afford a $1,200 purchase?',
    ]),
  );
});

describe('Activity chips', () => {
  const base = {
    currentMonth: '2026-12',
    overCategory: null,
    hasEntries: true,
    previousHasEntries: true,
  };
  it('asks about this month, and compares it to the last one', () => {
    expect(activityQuestions({ ...base, month: '2026-12', overCategory: 'Food' })).toEqual(
      expect.arrayContaining(['Why am I over on Food?', 'Compare to November']),
    );
    expect(activityQuestions({ ...base, month: '2026-12', previousHasEntries: false })).toEqual(
      expect.arrayContaining(['How am I doing this month?']),
    );
  });
  it('asks about a finished month Coach can still see', () => {
    expect(activityQuestions({ ...base, month: '2026-11', overCategory: 'Car' })).toEqual(
      expect.arrayContaining(['Why was I over on Car in November?', 'Compare November to October']),
    );
    // September is the oldest month Coach sees, so there is nothing to compare it to.
    expect(activityQuestions({ ...base, month: '2026-09' })).toEqual(
      expect.arrayContaining(['How did September go?']),
    );
  });
  it('asks about any past month with entries, never future or empty months', () => {
    expect(activityQuestions({ ...base, month: '2026-08' }).length).toBeGreaterThan(2);
    expect(activityQuestions({ ...base, month: '2027-01' })).toEqual([]);
    expect(activityQuestions({ ...base, month: '2026-12', hasEntries: false })).toEqual([]);
  });
});

describe('chartColumns', () => {
  const columns = chartColumns({
    kind: 'bar',
    title: 'Spending vs plan',
    bars: [
      { label: 'Food', amountCents: 61200, planCents: 50000 },
      { label: 'Gas', amountCents: 20000, planCents: 20000 },
      { label: 'Gifts', amountCents: 30600, planCents: null },
    ],
  });

  it('sizes bars and plans against the biggest number', () => {
    expect(columns[0].height).toBe(1);
    expect(columns[0].planHeight).toBeCloseTo(50000 / 61200);
    expect(columns[2].planHeight).toBeNull();
  });

  it('spent is harvest, red over the plan', () => {
    expect(columns.map((c) => c.tone)).toEqual(['over', 'harvest', 'harvest']);
  });

  it('writes the short amount and what a screen reader says', () => {
    expect(columns[0]).toMatchObject({
      shortText: '$612',
      detail: '$612 of $500 plan, $112 over',
      spoken: 'Food: $612 of $500 plan, $112 over',
    });
    expect(columns[1].spoken).toBe('Gas: $200 of $200 plan');
    expect(columns[2].spoken).toBe('Gifts: $306');
  });

  it('a chart without plans is green, below zero red, and zeros are flat', () => {
    const plain = chartColumns({
      kind: 'bar',
      title: 'Left over by month',
      bars: [
        { label: 'Oct', amountCents: 0, planCents: null },
        { label: 'Nov', amountCents: -8000, planCents: null },
        { label: 'Dec', amountCents: 40000, planCents: null },
      ],
    });
    expect(plain.map((c) => c.tone)).toEqual(['evergreen', 'over', 'evergreen']);
    expect(plain[0].height).toBe(0);
    expect(plain[1]).toMatchObject({ height: 0.2, shortText: '-$80' });
  });
});

describe('shortMoney', () => {
  it('keeps small amounts and shortens thousands', () => {
    expect(shortMoney(38200)).toBe('$382');
    expect(shortMoney(100000)).toBe('$1k');
    expect(shortMoney(123456)).toBe('$1.2k');
    expect(shortMoney(1240050)).toBe('$12k');
    expect(shortMoney(-8000)).toBe('-$80');
  });
});

describe('pieSlices', () => {
  const slices = pieSlices({
    kind: 'pie',
    title: 'Where it went',
    bars: [
      { label: 'Food', amountCents: 50000, planCents: null },
      { label: 'Rent', amountCents: 100000, planCents: null },
      { label: 'Gas', amountCents: 50000, planCents: null },
      { label: 'Fun', amountCents: 0, planCents: null },
    ],
  });

  it('splits the circle by share, biggest first, leaving out empty slices', () => {
    expect(slices.map((s) => [s.start, s.end])).toEqual([
      [0, 0.5],
      [0.5, 0.75],
      [0.75, 1],
    ]);
  });

  it('writes the amount, the percent and what a screen reader says', () => {
    expect(slices[0]).toMatchObject({
      amountText: '$1,000',
      percentText: '50%',
      spoken: 'Rent: $1,000, 50%',
    });
  });
});

describe('donutPath', () => {
  it('draws a ring slice with outer and inner arcs', () => {
    expect(donutPath(0, 0.25, 100, 20)).toBe(
      'M 50.00 0.00 A 50 50 0 0 1 100.00 50.00 L 80.00 50.00 A 30 30 0 0 0 50.00 20.00 Z',
    );
  });

  it('uses the long way round for slices over half', () => {
    expect(donutPath(0, 0.75, 100, 20)).toContain('A 50 50 0 1 1');
  });

  it('draws a whole circle as two halves', () => {
    expect(donutPath(0, 1, 100, 20).match(/M /g)).toHaveLength(2);
  });
});

describe('typing effect', () => {
  const answer = 'You are $112 over.\n\n- Food: $612\nNext: check Activity.';

  it('shows one word, then more as time passes, keeping line breaks', () => {
    expect(typedText(answer, 0)).toEqual({ shown: 'You', done: false });
    expect(typedText(answer, 40 * 3).shown).toBe('You are $112 over.');
    expect(typedText(answer, 40 * 4).shown).toBe('You are $112 over.\n\n-');
    expect(typedText(answer, 60_000)).toEqual({ shown: answer, done: true });
  });

  it('a long answer types faster, so it never takes more than 4 seconds', () => {
    expect(typingStep(50)).toBe(40);
    expect(typingStep(200)).toBe(20);
    const long = Array.from({ length: 300 }, () => 'word').join(' ');
    expect(typedText(long, TYPE_MAX_MS).done).toBe(true);
    expect(typedText(long, TYPE_MAX_MS / 2).done).toBe(false);
  });

  it('copes with an empty answer', () => {
    expect(typedText('', 0)).toEqual({ shown: '', done: true });
  });
});

describe('chats unused for 30 days are deleted', () => {
  it('counts the days left', () => {
    expect(chatDaysLeft(new Date(2026, 11, 17, 9), today)).toBe(30);
    expect(chatDaysLeft(new Date(2026, 11, 1), today)).toBe(14);
    expect(chatDaysLeft(new Date(2026, 10, 18), today)).toBe(1);
    expect(chatDaysLeft(new Date(2026, 10, 17), today)).toBe(0);
    expect(chatDaysLeft(null, today)).toBe(30);
  });

  it('says when', () => {
    expect(deletesIn(14)).toBe('Deletes in 14 days');
    expect(deletesIn(1)).toBe('Deletes tomorrow');
  });
});

describe('linkTarget', () => {
  const guide: CoachLink = {
    id: 'emergency-fund',
    kind: 'guide',
    title: 'How to build an emergency fund',
    url: 'https://www.monthfin.com/guides/emergency-fund',
  };

  it('opens a guide, and says it is in English for French', () => {
    expect(linkTarget(guide, 'en')).toEqual({ url: guide.url, englishOnly: false });
    expect(linkTarget(guide, 'fr')).toEqual({ url: guide.url, englishOnly: true });
    expect(
      linkTarget({ ...guide, kind: 'help', url: 'https://www.monthfin.com/help' }, 'fr'),
    ).toEqual({ url: 'https://www.monthfin.com/help', englishOnly: true });
  });

  it('opens Privacy and Terms in the app language', () => {
    const privacy: CoachLink = {
      ...guide,
      kind: 'privacy',
      url: 'https://www.monthfin.com/privacy',
    };
    expect(linkTarget(privacy, 'fr')).toEqual({
      url: 'https://www.monthfin.com/fr/confidentialite',
      englishOnly: false,
    });
    expect(linkTarget(privacy, 'en')?.url).toBe('https://www.monthfin.com/privacy');
    const terms: CoachLink = { ...guide, kind: 'terms', url: 'https://www.monthfin.com/terms' };
    expect(linkTarget(terms, 'fr')?.url).toBe('https://www.monthfin.com/fr/conditions');
    expect(linkTarget(terms, 'en')?.url).toBe('https://www.monthfin.com/terms');
  });

  it('never opens a page outside monthfin.com', () => {
    expect(linkTarget({ ...guide, url: 'https://evil.example/guides/x' }, 'en')).toBeNull();
    expect(
      linkTarget({ ...guide, url: 'https://www.monthfin.com.evil.example/x' }, 'en'),
    ).toBeNull();
  });
});

describe('a lower daily limit from the admin dashboard', () => {
  const CAP_ONLY = { paywall: false, dailyCap: true };
  it('stops and counts down sooner', () => {
    expect(questionsLeft(pro(8), today, 10).todayLeft).toBe(2);
    expect(coachLimit(pro(10), today, CAP_ONLY, 10)).toBe('daily-cap');
    expect(coachLimit(pro(10), today, CAP_ONLY)).toBeNull();
    expect(pillText(pro(8), today, CAP_ONLY, 10)).toBe('2 questions left today');
  });
});

describe('withPlan', () => {
  it('uses the plan the person has now', () => {
    expect(withPlan(free(3), true)).toEqual({ ...free(3), plan: 'pro' });
    expect(withPlan(pro(4), false)).toEqual({ ...pro(4), plan: 'free' });
    const same = free(1);
    expect(withPlan(same, false)).toBe(same);
  });

  it('gives Pro counters before the first question', () => {
    expect(withPlan(null, false)).toBeNull();
    expect(withPlan(null, true)).toEqual({
      plan: 'pro',
      freeUsed: 0,
      freeMonth: '',
      dayKey: '',
      dayCount: 0,
    });
    expect(coachLimit(withPlan(free(3), true), today, { paywall: true, dailyCap: true })).toBe(
      null,
    );
  });
});

describe('freeBackText', () => {
  it('names the first day of next month', () => {
    expect(freeBackText('2026-12-17')).toBe('Your 3 questions come back on Friday, January 1.');
    expect(freeBackText('2027-01-31')).toBe('Your 3 questions come back on Monday, February 1.');
  });
});

describe('free questions set on the dashboard', () => {
  const daily = { limit: 10, period: 'day' as const };
  afterEach(() => setCoachFreeRule(THREE));
  const used = (n: number, key: string) => ({
    plan: 'free' as const,
    freeUsed: n,
    freeMonth: key,
    dayKey: '2026-12-26',
    dayCount: n,
  });

  it('counts a day, and they come back tomorrow', () => {
    expect(questionsLeft(used(4, '2026-12-26'), '2026-12-26', 30, daily).freeLeft).toBe(6);
    expect(questionsLeft(used(10, '2026-12-26'), '2026-12-27', 30, daily).freeLeft).toBe(10);
    // Moving from a month to a day starts again at the full number.
    expect(questionsLeft(used(3, '2026-12'), '2026-12-26', 30, daily).freeLeft).toBe(10);
    expect(freeBackText('2026-12-26', daily)).toBe(
      'Your 10 questions come back on Sunday, December 27.',
    );
  });

  it('says the rule and "today" in the texts', () => {
    expect(freeRuleText()).toBe('3 questions a month');
    setCoachFreeRule(daily);
    expect(freeRuleText()).toBe('10 questions a day');
    const paywall = { paywall: true, dailyCap: true };
    expect(pillText(used(4, '2026-12-26'), '2026-12-26', paywall)).toBe('6 questions left today');
    expect(pillText(used(10, '2026-12-26'), '2026-12-26', paywall)).toBe('No questions left today');
    expect(problemText('paywall')).toBe('You’ve used today’s questions.');
    expect(freeRuleText({ limit: 1, period: 'month' })).toBe('1 question a month');
  });
});

describe('welcome', () => {
  it('says the long hello only the first time, then a short welcome back', () => {
    const first = welcomeTexts(true, 'Good evening', 'Josue');
    expect(first).toHaveLength(1);
    expect(first[0]).toContain('I’m Coach, your personal companion');
    expect(welcomeTexts(true, 'Good evening', '')[0]).toMatch(/^Good evening! I’m Coach/);
    const back = welcomeTexts(false, 'Good evening', 'Josue');
    expect(back).toHaveLength(4);
    expect(back[0]).toBe(
      'Good evening, Josue! Welcome back to Coach. How can I help you today? Here’s your month so far:',
    );
    expect(welcomeTexts(false, 'Hi', '')[3]).toMatch(/^Hi! Ready when you are/);
  });

  it('knows when the long hello is due', () => {
    const none = { welcomedAt: null, consentAt: null, agreedNow: false };
    expect(isFirstWelcome({ ...none, agreedNow: true }, '2026-12-28')).toBe(true);
    expect(isFirstWelcome(none, '2026-12-28')).toBe(false);
    expect(isFirstWelcome({ ...none, consentAt: new Date(2026, 11, 22) }, '2026-12-28')).toBe(true);
    expect(isFirstWelcome({ ...none, consentAt: new Date(2026, 11, 1) }, '2026-12-28')).toBe(false);
    expect(
      isFirstWelcome(
        { welcomedAt: new Date(), consentAt: new Date(), agreedNow: true },
        '2026-12-28',
      ),
    ).toBe(false);
  });
});

describe('suggested questions pool', () => {
  it('fits the household and has plenty to pick from', () => {
    const pool = suggestions('Food', true, true);
    expect(pool).toContain('Why am I over on Food?');
    expect(pool).toContain('Which debt should I put extra money on?');
    expect(pool).toContain('Am I on track with my goals?');
    expect(new Set(pool).size).toBe(pool.length);
    const plain = suggestions(null, false);
    expect(plain).not.toContain('Am I on track with my goals?');
    expect(plain).toContain('How much could I save each month?');
    expect(plain.length).toBeGreaterThan(10);
  });
});
