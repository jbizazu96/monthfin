// Coach limits and prices in one place (design: MonthFin-Coach-workflow.pdf), so they are easy
// to change. The askCoach Cloud Function (functions/) keeps its own copy of the limits: it is a
// separate package and the only place that enforces them.

/** Free questions every person gets each month (Josue's choice), before Coach Pro. */
export const COACH_FREE_QUESTIONS = 3;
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
export const COACH_LIMITS: CoachLimits = { paywall: false, dailyCap: true };
/** With only the daily cap on, the pill shows up once this few questions are left today. */
export const COACH_FEW_LEFT = 5;

/** Longest question a person can type. */
export const COACH_QUESTION_MAX_CHARS = 500;
/** Longest month summary sent with a question. */
export const COACH_SUMMARY_MAX_CHARS = 2000;
/** Earlier messages of the chat sent with a question. */
export const COACH_HISTORY_MESSAGES = 6;

/**
 * A chat nobody has asked in for this many days is deleted, with its messages (Josue's rule);
 * each question starts the count again. The cleanCoachChats function does it every night;
 * same number in functions/src/coach.ts.
 */
export const COACH_CHAT_DAYS = 30;

/**
 * Coach Pro plans (Josue's choice): Single and Couple only. In a family the parents are the
 * couple; anyone else can take a Single. Families stay at the heart of MonthFin (the free
 * Family household, guides and advice); only the paid plan has no Family tier.
 */
export const COACH_PLANS = [
  { id: 'single', name: 'Single', people: 1, monthlyCents: 499, yearlyCents: 3999 },
  { id: 'couple', name: 'Couple', people: 2, monthlyCents: 799, yearlyCents: 5999 },
] as const;
