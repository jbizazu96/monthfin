import { canAskForReview, isReviewMoment, REVIEW_EVERY_DAYS } from '../logic';

describe('rating requests', () => {
  it('come after happy moments only', () => {
    expect(isReviewMoment(['goal-abc-100'])).toBe(true);
    expect(isReviewMoment(['streak-7', 'debt-free'])).toBe(true);
    expect(isReviewMoment(['under-plan-2026-11'])).toBe(true);
    expect(isReviewMoment(['streak-7'])).toBe(true);
    expect(isReviewMoment(['streak-30'])).toBe(true);
    expect(isReviewMoment(['goal-abc-50', 'checkin-1'])).toBe(false);
    expect(isReviewMoment([])).toBe(false);
  });

  it('wait months between requests', () => {
    expect(REVIEW_EVERY_DAYS).toBe(90);
    expect(canAskForReview(null, '2026-12-18')).toBe(true);
    expect(canAskForReview('2026-12-01', '2026-12-18')).toBe(false);
    expect(canAskForReview('2026-09-20', '2026-12-18')).toBe(false);
    expect(canAskForReview('2026-09-19', '2026-12-18')).toBe(true);
    expect(canAskForReview('nonsense', '2026-12-18')).toBe(true);
  });
});
