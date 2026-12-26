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
/** Coach Pro: questions a day, reset at midnight in the person's time zone. */
export const COACH_DAILY_LIMIT = 30;
/** Which limits stop a question. Every question is counted either way. */
export interface CoachLimits {
  /** 3 free questions a month, then Coach Pro. Off until RevenueCat is in (Josue's choice). */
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
/** Longest month summary sent with a question (room for 12 past months with MonthFin Pro). */
export const COACH_SUMMARY_MAX_CHARS = 3000;
/** Finished months Coach sees: 3 on Free, 12 with MonthFin Pro ("Coach looks back 12 months"). */
export const COACH_PAST_MONTHS = { free: 3, pro: 12 } as const;
/** Earlier messages of the chat sent with a question. */
export const COACH_HISTORY_MESSAGES = 6;

/**
 * A chat nobody has asked in for this many days is deleted, with its messages (Josue's rule);
 * each question starts the count again. The cleanCoachChats function does it every night;
 * same number in functions/src/coach.ts.
 */
export const COACH_CHAT_DAYS = 30;

// The paid plans (MonthFin Pro Single and Couple) are in src/lib/plans.
