// Coach limits and prices in one place (design: MonthFin-Coach-workflow.pdf), so they are easy
// to change. The askCoach Cloud Function (functions/) keeps its own copy of the limits: it is a
// separate package and the only place that enforces them.

/** Free questions every person gets each month by default (Josue's choice), before Coach Pro. */
export const COACH_FREE_QUESTIONS = 30;
/**
 * MonthFin Essential's Coach questions: how many, and whether they come back each month or each
 * day. Set on the admin dashboard (`config/app.coach`); the askCoach function enforces it.
 */
export interface FreeRule {
  limit: number;
  period: 'month' | 'day';
}
export const COACH_FREE_DEFAULT: FreeRule = { limit: COACH_FREE_QUESTIONS, period: 'month' };
/** The most free questions the dashboard allows. */
export const COACH_FREE_MAX = 30;
/**
 * MonthFin Pro's Coach questions a month (Josue's choice, Dec 26, 2026; each partner on Couple
 * gets their own), back on the 1st. Set on the admin dashboard (`config/app.coach.proLimit`).
 */
export const COACH_PRO_QUESTIONS = 120;
/** The most MonthFin Pro questions a month the dashboard allows. */
export const COACH_PRO_MAX = 300;
/** Questions a day for everyone, reset at midnight in the person's time zone (a brake). */
export const COACH_DAILY_LIMIT = 30;
/** Which limits stop a question. Every question is counted either way. */
export interface CoachLimits {
  /** Each plan's questions (MonthFin Essential's, MonthFin Pro's month). */
  paywall: boolean;
  /** 30 questions a day for everyone, so nobody can run up the Anthropic bill. */
  dailyCap: boolean;
}
/** Must match COACH_LIMITS in functions/src/coach.ts (the function is what enforces them). */
export const COACH_LIMITS: CoachLimits = { paywall: true, dailyCap: true };
/** With only the daily cap on, the pill shows up once this few questions are left today. */
export const COACH_FEW_LEFT = 5;

/** Longest question a person can type. */
export const COACH_QUESTION_MAX_CHARS = 500;
/** Longest summary sent with a question (room for years of months). Must match functions/src/coach.ts. */
export const COACH_SUMMARY_MAX_CHARS = 8000;
/**
 * Finished months Coach sees (Josue's rule, Dec 2026): MonthFin Essential its 12 months of
 * history (11 finished plus this one), MonthFin Pro every month logged. A long summary trims
 * months older than `keep` first (the year totals still hold them), and never below `min`.
 */
export const COACH_PAST_MONTHS = { essential: 11, keep: 12, min: 3 } as const;
/** Earlier messages of the chat sent with a question. */
export const COACH_HISTORY_MESSAGES = 6;

/**
 * A chat nobody has asked in for this many days is deleted, with its messages (Josue's rule);
 * each question starts the count again. The cleanCoachChats function does it every night;
 * same number in functions/src/coach.ts.
 */
export const COACH_CHAT_DAYS = 30;

// The paid plans (MonthFin Pro Single and Couple) are in src/lib/plans.
