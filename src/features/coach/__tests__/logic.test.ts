import type { CoachState } from '@/types';

import {
  activityQuestions,
  answerNote,
  canSend,
  coachLimit,
  coachProblem,
  coachSubtitle,
  mostOverCategory,
  pillText,
  PROBLEM_TEXT,
  questionsLeft,
  suggestions,
  threadSubtitle,
} from '../logic';

const today = '2026-12-17';
const free = (freeUsed: number): CoachState => ({
  plan: 'free',
  freeUsed,
  dayKey: today,
  dayCount: freeUsed,
});
const pro = (dayCount: number, dayKey = today): CoachState => ({
  plan: 'pro',
  freeUsed: 3,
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
});

describe('pill and limits', () => {
  it('shows nothing and stops nobody while limits are off', () => {
    expect(pillText(free(3), today, false)).toBeNull();
    expect(coachLimit(free(3), today, false)).toBeNull();
  });
  it('counts down free questions', () => {
    expect(pillText(null, today, true)).toBe('3 free questions left');
    expect(pillText(free(2), today, true)).toBe('1 free question left');
    expect(pillText(free(3), today, true)).toBe('No free questions left');
    expect(coachLimit(free(2), today, true)).toBeNull();
    expect(coachLimit(free(3), today, true)).toBe('paywall');
  });
  it('shows Pro questions left today and the cap', () => {
    expect(pillText(pro(3), today, true)).toBe('Coach Pro · 27 left today');
    expect(pillText(pro(30), today, true)).toBe('Coach Pro · back at midnight');
    expect(coachLimit(pro(29), today, true)).toBeNull();
    expect(coachLimit(pro(30), today, true)).toBe('daily-cap');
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
  expect(PROBLEM_TEXT.offline).toBe('Coach needs a connection. Your entries still save offline.');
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
  expect(suggestions('Food', true)).toEqual([
    'How am I doing this month?',
    'Why am I over on Food?',
    'When will I be debt-free?',
    'Can I afford a $1,200 purchase?',
  ]);
  expect(suggestions(null, false)).toEqual([
    'How am I doing this month?',
    'Where is most of my money going?',
    'How much could I save each month?',
    'Can I afford a $1,200 purchase?',
  ]);
});

describe('Activity chips', () => {
  const base = {
    currentMonth: '2026-12',
    overCategory: null,
    hasEntries: true,
    previousHasEntries: true,
  };
  it('asks about this month, and compares it to the last one', () => {
    expect(activityQuestions({ ...base, month: '2026-12', overCategory: 'Food' })).toEqual([
      'Why am I over on Food?',
      'Compare to November',
    ]);
    expect(activityQuestions({ ...base, month: '2026-12', previousHasEntries: false })).toEqual([
      'How am I doing this month?',
    ]);
  });
  it('asks about a finished month Coach can still see', () => {
    expect(activityQuestions({ ...base, month: '2026-11', overCategory: 'Car' })).toEqual([
      'Why was I over on Car in November?',
      'Compare November to October',
    ]);
    // September is the oldest month Coach sees, so there is nothing to compare it to.
    expect(activityQuestions({ ...base, month: '2026-09' })).toEqual(['How did September go?']);
  });
  it('has no chips for older months, future months or empty months', () => {
    expect(activityQuestions({ ...base, month: '2026-08' })).toEqual([]);
    expect(activityQuestions({ ...base, month: '2027-01' })).toEqual([]);
    expect(activityQuestions({ ...base, month: '2026-12', hasEntries: false })).toEqual([]);
  });
});
