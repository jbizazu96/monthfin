// When to ask for a store rating (pure rules, tested). Josue's choice: right after a happy moment.

/**
 * Big wins worth a rating request: a goal reached, debts paid off, a week or more of logging
 * (Josue's choice: from the 7-day streak, so people are asked after real use, not on day 1),
 * under plan.
 */
const HAPPY_WIN =
  /^(goal-.+-100|debt-first|cards-paid|debt-free|streak-7|streak-30|streak-100|under-plan-.+)$/;

export function isReviewMoment(winIds: string[]): boolean {
  return winIds.some((id) => HAPPY_WIN.test(id));
}

/**
 * Days between rating requests: about 4 a year at most. Apple shows the prompt at most 3 times
 * in 365 days and Google has its own quota; a request past them shows nothing.
 */
export const REVIEW_EVERY_DAYS = 90;

/** Whether enough time passed since the last request ('YYYY-MM-DD' dates, or never asked). */
export function canAskForReview(lastAskedOn: string | null | undefined, today: string): boolean {
  if (!lastAskedOn) return true;
  const days = (Date.parse(today) - Date.parse(lastAskedOn)) / (24 * 3600 * 1000);
  return !Number.isFinite(days) || days >= REVIEW_EVERY_DAYS;
}
