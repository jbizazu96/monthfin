import { goalOnTrack, goalPace, goalProgress } from '../goals';

describe('goalPace', () => {
  it('spreads the gap over the months left (Emergency fund: $5,000 by Dec 2027)', () => {
    expect(goalPace(500000, 0, 12)).toBe(41667); // $416.67 -> shows as $417
    expect(goalPace(500000, 240000, 12)).toBe(21667);
  });

  it('is zero once the goal is reached', () => {
    expect(goalPace(500000, 500000, 12)).toBe(0);
    expect(goalPace(500000, 600000, 12)).toBe(0);
  });

  it('asks for the whole gap when no months are left', () => {
    expect(goalPace(500000, 100000, 0)).toBe(400000);
    expect(goalPace(500000, 100000, -2)).toBe(400000);
  });
});

describe('goalOnTrack', () => {
  it('is on track when the plan covers the pace', () => {
    expect(goalOnTrack(41700, 41667)).toBe(true);
    expect(goalOnTrack(41667, 41667)).toBe(true);
    expect(goalOnTrack(30000, 41667)).toBe(false);
  });
});

describe('goalProgress', () => {
  it('is a share between 0 and 1', () => {
    expect(goalProgress(500000, 240000)).toBe(0.48);
    expect(goalProgress(500000, 700000)).toBe(1);
    expect(goalProgress(500000, -10)).toBe(0);
    expect(goalProgress(0, 0)).toBe(1);
  });
});
