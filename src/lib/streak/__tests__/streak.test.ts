import { EMPTY_STREAK, liveStreak, logDay, loggedToday, type Streak } from '..';

const run = (days: string[], start: Streak = EMPTY_STREAK) =>
  days.reduce((streak, day) => logDay(streak, day), start);

describe('logging streak', () => {
  it('counts days in a row and ignores a second log the same day', () => {
    const streak = run(['2026-12-01', '2026-12-02', '2026-12-02', '2026-12-03']);
    expect(streak).toEqual({
      current: 3,
      best: 3,
      lastLoggedOn: '2026-12-03',
      freeDayOn: null,
    });
    expect(logDay(streak, '2026-12-01')).toBe(streak);
  });

  it('forgives one missed day a week', () => {
    const streak = run(['2026-12-01', '2026-12-02', '2026-12-04']);
    expect(streak.current).toBe(3);
    expect(streak.freeDayOn).toBe('2026-12-03');
    // A second missed day within the week starts over, but the best is kept.
    const again = run(['2026-12-05', '2026-12-07'], streak);
    expect(again.current).toBe(1);
    expect(again.best).toBe(4);
    // A week later, a missed day is forgiven again.
    const later = run(['2026-12-08', '2026-12-09', '2026-12-11'], again);
    expect(later.current).toBe(4);
  });

  it('starts over after two missed days', () => {
    expect(run(['2026-12-01', '2026-12-02', '2026-12-05']).current).toBe(1);
  });

  it('shows the streak while it is still alive', () => {
    const streak = run(['2026-12-01', '2026-12-02']);
    expect(liveStreak(streak, '2026-12-02')).toBe(2);
    expect(liveStreak(streak, '2026-12-03')).toBe(2);
    expect(liveStreak(streak, '2026-12-04')).toBe(2);
    expect(liveStreak(streak, '2026-12-05')).toBe(0);
    expect(liveStreak({ ...streak, freeDayOn: '2026-11-30' }, '2026-12-04')).toBe(0);
    expect(liveStreak(EMPTY_STREAK, '2026-12-05')).toBe(0);
  });

  it('knows whether today is logged', () => {
    const six = run([
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]);
    const seven = logDay(six, '2026-12-07');
    expect(seven.current).toBe(7);
    expect(loggedToday(seven, '2026-12-07')).toBe(true);
    expect(loggedToday(null, '2026-12-07')).toBe(false);
  });
});
