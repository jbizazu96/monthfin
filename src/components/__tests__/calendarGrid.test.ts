import { monthGrid } from '../calendarGrid';

describe('monthGrid', () => {
  it('lays out January 2027 in Sunday-first weeks', () => {
    // January 1, 2027 is a Friday, so the first week has five empty slots.
    const weeks = monthGrid(new Date(2027, 0, 15));
    expect(weeks).toHaveLength(6);
    expect(weeks[0].slice(0, 5)).toEqual([null, null, null, null, null]);
    expect(weeks[0][5]?.getDate()).toBe(1);
    expect(weeks[5][0]?.getDate()).toBe(31);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
  });

  it('handles a month that starts on Sunday', () => {
    // February 2026 starts on a Sunday and has exactly four weeks.
    const weeks = monthGrid(new Date(2026, 1, 1));
    expect(weeks).toHaveLength(4);
    expect(weeks[0][0]?.getDate()).toBe(1);
    expect(weeks[3][6]?.getDate()).toBe(28);
  });
});
