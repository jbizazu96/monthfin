// Coach screens: pure rules (no React, no Firebase), tested in __tests__/logic.test.ts.

import { format } from 'date-fns';

import { COACH_DAILY_LIMIT, COACH_FREE_QUESTIONS, COACH_QUESTION_MAX_CHARS } from '@/lib/coach';
import { addMonthsToKey, formatMonth, monthOfDateKey } from '@/lib/money';
import type { Category, CoachState, DateKey, MonthKey } from '@/types';

/** Why a question can't be sent now. */
export type CoachLimit = 'paywall' | 'daily-cap';

/** Free questions left and Pro questions left today. */
export function questionsLeft(
  state: CoachState | null,
  today: DateKey,
): { freeLeft: number; todayLeft: number } {
  const usedToday = state && state.dayKey === today ? state.dayCount : 0;
  return {
    freeLeft: Math.max(0, COACH_FREE_QUESTIONS - (state?.freeUsed ?? 0)),
    todayLeft: Math.max(0, COACH_DAILY_LIMIT - usedToday),
  };
}

/** Whether the next question is stopped (only when limits are on; the function checks too). */
export function coachLimit(
  state: CoachState | null,
  today: DateKey,
  enforce: boolean,
): CoachLimit | null {
  if (!enforce) return null;
  const { freeLeft, todayLeft } = questionsLeft(state, today);
  if (state?.plan === 'pro') return todayLeft === 0 ? 'daily-cap' : null;
  return freeLeft === 0 ? 'paywall' : null;
}

/** The pill under the title; null while limits are off (nobody is counted down). */
export function pillText(
  state: CoachState | null,
  today: DateKey,
  enforce: boolean,
): string | null {
  if (!enforce) return null;
  const { freeLeft, todayLeft } = questionsLeft(state, today);
  if (state?.plan === 'pro') {
    return todayLeft === 0 ? 'Coach Pro · back at midnight' : `Coach Pro · ${todayLeft} left today`;
  }
  if (freeLeft === 0) return 'No free questions left';
  return `${freeLeft} free ${freeLeft === 1 ? 'question' : 'questions'} left`;
}

/** A question can be sent when it has words and fits the 500 characters. */
export function canSend(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.length > 0 && trimmed.length <= COACH_QUESTION_MAX_CHARS;
}

/** What went wrong with a question, from askCoach's error. */
export type CoachProblem = 'offline' | 'paywall' | 'daily-cap' | 'deleted' | 'failed';

export function coachProblem(error: { status?: string; reason?: string } | null): CoachProblem {
  if (!error) return 'failed';
  if (error.status === 'OFFLINE') return 'offline';
  if (error.status === 'RESOURCE_EXHAUSTED') {
    return error.reason === 'daily-cap' ? 'daily-cap' : 'paywall';
  }
  if (error.status === 'NOT_FOUND') return 'deleted';
  return 'failed';
}

/** The words shown in the chat for a problem (the paywall and the cap have their own cards). */
export const PROBLEM_TEXT: Record<CoachProblem, string> = {
  offline: 'Coach needs a connection. Your entries still save offline.',
  failed: "Coach couldn't answer just now. Try again.",
  deleted: 'That chat was deleted. Start a new one.',
  paywall: "You've used your free questions.",
  'daily-cap': "That's all the questions for today. Coach is back at midnight.",
};

/** "Answers from your December numbers" under the title. */
export function coachSubtitle(today: DateKey): string {
  return `Answers from your ${formatMonth(monthOfDateKey(today), 'MMMM')} numbers`;
}

/** Under an answer: "Based on your December totals". */
export function answerNote(month: MonthKey): string {
  return `Based on your ${formatMonth(month, 'MMMM')} totals`;
}

/** A chat in Past chats: "Today · 2 messages", "Dec 9 · 6 messages", "Nov 14, 2025 · 4 messages". */
export function threadSubtitle(
  updatedAt: Date | null,
  messageCount: number,
  today: DateKey,
): string {
  const count = `${messageCount} ${messageCount === 1 ? 'message' : 'messages'}`;
  if (!updatedAt) return count;
  const day = format(updatedAt, 'yyyy-MM-dd');
  let when: string;
  if (day === today) when = 'Today';
  else if (day.slice(0, 4) === today.slice(0, 4)) when = format(updatedAt, 'MMM d');
  else when = format(updatedAt, 'MMM d, yyyy');
  return `${when} · ${count}`;
}

/** The spending category furthest over its plan this month; null when none is over. */
export function mostOverCategory(
  categories: Pick<Category, 'id' | 'name' | 'kind'>[],
  actual: Record<string, number>,
  planned: Record<string, number>,
): string | null {
  let best: { name: string; over: number } | null = null;
  for (const category of categories) {
    if (category.kind !== 'expense') continue;
    const plan = planned[category.id] ?? 0;
    const over = (actual[category.id] ?? 0) - plan;
    if (plan > 0 && over > 0 && (!best || over > best.over)) best = { name: category.name, over };
  }
  return best?.name ?? null;
}

/** "Try asking" on an empty chat: always four, fitted to what the household has. */
export function suggestions(overCategory: string | null, hasDebts: boolean): string[] {
  return [
    'How am I doing this month?',
    overCategory ? `Why am I over on ${overCategory}?` : 'Where is most of my money going?',
    hasDebts ? 'When will I be debt-free?' : 'How much could I save each month?',
    'Can I afford a $1,200 purchase?',
  ];
}

/** Finished months the summary sends with a question (useCoachSummary's PAST_MONTHS). */
const SUMMARY_PAST_MONTHS = 3;

/**
 * "Ask Coach about December" chips on Activity: up to two questions about the month shown.
 * Only for months Coach can see (this month and the last 3 finished ones) that have entries.
 */
export function activityQuestions({
  month,
  currentMonth,
  overCategory,
  hasEntries,
  previousHasEntries,
}: {
  month: MonthKey;
  currentMonth: MonthKey;
  overCategory: string | null;
  hasEntries: boolean;
  previousHasEntries: boolean;
}): string[] {
  const oldest = addMonthsToKey(currentMonth, -SUMMARY_PAST_MONTHS);
  if (!hasEntries || month > currentMonth || month < oldest) return [];
  const name = formatMonth(month, 'MMMM');
  const previous = addMonthsToKey(month, -1);
  const previousName = formatMonth(previous, 'MMMM');
  const current = month === currentMonth;
  const questions = [
    current
      ? overCategory
        ? `Why am I over on ${overCategory}?`
        : 'How am I doing this month?'
      : overCategory
        ? `Why was I over on ${overCategory} in ${name}?`
        : `How did ${name} go?`,
  ];
  if (previousHasEntries && previous >= oldest) {
    questions.push(current ? `Compare to ${previousName}` : `Compare ${name} to ${previousName}`);
  }
  return questions;
}
