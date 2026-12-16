import { categoryStatus, totalPlanned } from '../budget';

describe('categoryStatus', () => {
  it('is over when actual beats the plan (Food: $612 of $500)', () => {
    expect(categoryStatus(50000, 61200)).toEqual({
      plannedCents: 50000,
      actualCents: 61200,
      diffCents: 11200,
      remainingCents: 0,
      ratio: 1.224,
      state: 'over',
    });
  });

  it('gives a heads-up from 80% of the plan', () => {
    expect(categoryStatus(20000, 16000).state).toBe('heads_up');
    expect(categoryStatus(20000, 20000).state).toBe('heads_up');
  });

  it('is on track below 80%', () => {
    const status = categoryStatus(30000, 18800); // Car: $188 of $300
    expect(status.state).toBe('on_track');
    expect(status.remainingCents).toBe(11200);
  });

  it('handles categories with no plan', () => {
    expect(categoryStatus(0, 0)).toMatchObject({ state: 'unplanned', ratio: null });
    expect(categoryStatus(0, 500)).toMatchObject({ state: 'over', diffCents: 500 });
  });
});

describe('totalPlanned', () => {
  it('adds every planned amount', () => {
    expect(totalPlanned({ rent: 98404, food: 55000, car: 25000 })).toBe(178404);
    expect(totalPlanned({})).toBe(0);
  });
});
