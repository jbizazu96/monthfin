import {
  COACH_FREE_DEFAULT,
  COACH_PRO_QUESTIONS,
  coachFreeRule,
  coachProLimit,
  freeKey,
  planKey,
  setCoachFreeRule,
  setCoachProLimit,
} from '@/lib/coach';

afterEach(() => {
  setCoachFreeRule(COACH_FREE_DEFAULT);
  setCoachProLimit(COACH_PRO_QUESTIONS);
});

it('keeps the plans’ question numbers from the dashboard', () => {
  expect(coachFreeRule()).toEqual(COACH_FREE_DEFAULT);
  expect(coachProLimit()).toBe(120);
  setCoachFreeRule({ limit: 10, period: 'day' });
  setCoachProLimit(200);
  expect(coachFreeRule()).toEqual({ limit: 10, period: 'day' });
  expect(coachProLimit()).toBe(200);
});

it('counts each plan in its own period', () => {
  expect(freeKey('month', '2026-12-26')).toBe('2026-12');
  expect(freeKey('day', '2026-12-26')).toBe('2026-12-26');
  expect(planKey('free', 'day', '2026-12-26')).toBe('2026-12-26');
  expect(planKey('pro', 'day', '2026-12-26')).toBe('pro:2026-12');
});
