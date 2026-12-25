import { appleBarSpot, cardSide, inTabBar, spotlight, tourSteps } from '../logic';

describe('tourSteps', () => {
  it('walks Home, the + and the tabs, leaving out what is not shown', () => {
    expect(tourSteps({ coach: true, planAhead: true }).map((s) => s.id)).toEqual([
      'welcome',
      'money',
      'add',
      'planAhead',
      'activity',
      'coach',
      'profile',
    ]);
    expect(tourSteps({ coach: false, planAhead: false }).map((s) => s.id)).toEqual([
      'welcome',
      'money',
      'add',
      'activity',
      'profile',
    ]);
  });
});

describe('appleBarSpot', () => {
  const screen = { width: 440, height: 956, bottomInset: 34 };

  it('puts the + at the right edge and the tabs across the bar', () => {
    const plus = appleBarSpot('add', screen);
    expect(plus.x + plus.width / 2).toBe(389);
    expect(plus.y + plus.height / 2).toBe(904);
    const centers = (['activity', 'coach', 'profile'] as const).map((t) => {
      const r = appleBarSpot(t, screen);
      return r.x + r.width / 2;
    });
    expect(centers).toEqual([145.75, 224.25, 302.75]);
  });

  it('keeps room under the bar on phones without a home bar', () => {
    const r = appleBarSpot('add', { ...screen, bottomInset: 0 });
    expect(r.y + r.height / 2).toBe(926);
  });
});

describe('inTabBar', () => {
  it('is the + and the tabs, not places on Home', () => {
    expect(['add', 'activity', 'coach', 'profile'].every((t) => inTabBar(t as never))).toBe(true);
    expect(inTabBar('money')).toBe(false);
    expect(inTabBar(null)).toBe(false);
  });
});

describe('spotlight and the card', () => {
  const screen = { width: 400, height: 800 };

  it('adds room around the target, kept on screen', () => {
    expect(spotlight({ x: 20, y: 100, width: 100, height: 50 }, screen)).toEqual({
      x: 12,
      y: 92,
      width: 116,
      height: 66,
    });
    expect(spotlight({ x: 0, y: 0, width: 400, height: 800 }, screen)).toEqual({
      x: 4,
      y: 4,
      width: 392,
      height: 792,
    });
  });

  it('puts the card on the roomier side', () => {
    expect(cardSide({ x: 0, y: 100, width: 10, height: 100 }, 800)).toBe('below');
    expect(cardSide({ x: 0, y: 700, width: 10, height: 60 }, 800)).toBe('above');
  });
});
