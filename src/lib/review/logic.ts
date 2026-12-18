// When to ask for a store rating (pure rules, tested). Josue's choice: right after a happy moment.

/** Big wins worth a rating request: a goal reached, debts paid off, a long streak, under plan. */
const HAPPY_WIN =
  /^(goal-.+-100|debt-first|cards-paid|debt-free|streak-30|streak-100|under-plan-.+)$/;

export function isReviewMoment(winIds: string[]): boolean {
  return winIds.some((id) => HAPPY_WIN.test(id));
}

/** Days between rating requests (Apple and Google also limit how often the prompt shows). */
export const REVIEW_EVERY_DAYS = 120;

/** Whether enough time passed since the last request ('YYYY-MM-DD' dates, or never asked). */
export function canAskForReview(lastAskedOn: string | null | undefined, today: string): boolean {
  if (!lastAskedOn) return true;
  const days = (Date.parse(today) - Date.parse(lastAskedOn)) / (24 * 3600 * 1000);
  return !Number.isFinite(days) || days >= REVIEW_EVERY_DAYS;
}
