// Coach limits and prices in one place (design: MonthFin-Coach-workflow.pdf), so they are easy
// to change. The askCoach Cloud Function (functions/) keeps its own copy of the limits: it is a
// separate package and the only place that enforces them.

/** Questions every account gets before Coach Pro. */
export const COACH_FREE_QUESTIONS = 3;
/** Coach Pro: questions a day, reset at midnight in the person's time zone. */
export const COACH_DAILY_LIMIT = 30;
/**
 * Off until RevenueCat is in (Josue's choice): the counters and the paywall sheet exist, but
 * nobody is stopped at 3 free questions or 30 a day. Turn on together with the function's copy.
 */
export const COACH_ENFORCE_LIMITS = false;

/** Longest question a person can type. */
export const COACH_QUESTION_MAX_CHARS = 500;
/** Longest month summary sent with a question. */
export const COACH_SUMMARY_MAX_CHARS = 2000;
/** Earlier messages of the chat sent with a question. */
export const COACH_HISTORY_MESSAGES = 6;

/** Coach Pro plans. Couple and family prices are not decided yet. */
export const COACH_PLANS = [
  { id: 'single', name: 'Single', people: 1, monthlyCents: 699, yearlyCents: 4999 },
  { id: 'couple', name: 'Couple', people: 2, monthlyCents: null, yearlyCents: null },
  { id: 'family', name: 'Family', people: 8, monthlyCents: null, yearlyCents: null },
] as const;
