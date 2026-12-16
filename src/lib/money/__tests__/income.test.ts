import {
  averageMonthly,
  expectedIncomeInMonth,
  expectedPaydays,
  firstPaydayToAsk,
  nextPayday,
  paydaysBetween,
  paydaysInMonth,
} from '../income';

describe('paydaysInMonth', () => {
  it('finds biweekly paydays on real dates, including 3-paycheck months', () => {
    // Husband paid Fridays every two weeks: Oct 2, 16, 30 2026 (from the family budget).
    expect(paydaysInMonth('2026-10-02', 'biweekly', '2026-10')).toEqual([
      '2026-10-02',
      '2026-10-16',
      '2026-10-30',
    ]);
    expect(paydaysInMonth('2026-10-02', 'biweekly', '2026-11')).toEqual([
      '2026-11-13',
      '2026-11-27',
    ]);
  });

  it('works backwards from an anchor in the future', () => {
    expect(paydaysInMonth('2026-12-25', 'biweekly', '2026-11')).toEqual([
      '2026-11-13',
      '2026-11-27',
    ]);
  });

  it('finds weekly paydays', () => {
    expect(paydaysInMonth('2026-12-04', 'weekly', '2026-12')).toEqual([
      '2026-12-04',
      '2026-12-11',
      '2026-12-18',
      '2026-12-25',
    ]);
  });

  it('keeps monthly pay on the same day, or the last day of short months', () => {
    expect(paydaysInMonth('2026-01-15', 'monthly', '2026-06')).toEqual(['2026-06-15']);
    expect(paydaysInMonth('2026-01-31', 'monthly', '2026-02')).toEqual(['2026-02-28']);
  });

  it('only pays yearly items in their month', () => {
    expect(paydaysInMonth('2026-04-15', 'yearly', '2027-04')).toEqual(['2027-04-15']);
    expect(paydaysInMonth('2026-04-15', 'yearly', '2027-05')).toEqual([]);
  });
});

describe('expectedPaydays', () => {
  it('skips paydays before the first one', () => {
    expect(expectedPaydays('2026-12-11', 'weekly', '2026-12')).toEqual([
      '2026-12-11',
      '2026-12-18',
      '2026-12-25',
    ]);
  });
});

describe('expectedIncomeInMonth', () => {
  it('adds every paycheck that lands in the month', () => {
    const items = [
      { amountCents: 259600, frequency: 'biweekly' as const, nextDate: '2026-10-02' },
      { amountCents: 152000, frequency: 'biweekly' as const, nextDate: '2026-10-09' },
    ];
    // Oct: husband x3, wife x2 (Oct 9, 23)
    expect(expectedIncomeInMonth(items, '2026-10')).toBe(259600 * 3 + 152000 * 2);
  });
});

describe('averageMonthly', () => {
  it('averages over a year', () => {
    expect(averageMonthly(259600, 'biweekly') + averageMonthly(152000, 'biweekly')).toBe(891800);
    expect(averageMonthly(100000, 'weekly')).toBe(433333);
    expect(averageMonthly(100000, 'monthly')).toBe(100000);
    expect(averageMonthly(120000, 'yearly')).toBe(10000);
  });
});

describe('nextPayday', () => {
  it('adds real days for weekly and biweekly pay', () => {
    expect(nextPayday('2026-12-26', 'weekly')).toBe('2027-01-02');
    expect(nextPayday('2026-12-18', 'biweekly')).toBe('2027-01-01');
  });

  it('keeps the day of the month for monthly pay, clamped to short months', () => {
    expect(nextPayday('2026-12-15', 'monthly')).toBe('2027-01-15');
    expect(nextPayday('2027-01-31', 'monthly')).toBe('2027-02-28');
    // After a short month it goes back to the 31st.
    expect(nextPayday('2027-02-28', 'monthly', 31)).toBe('2027-03-31');
  });

  it('adds a year for yearly pay', () => {
    expect(nextPayday('2026-03-01', 'yearly')).toBe('2027-03-01');
  });
});

describe('firstPaydayToAsk', () => {
  it('asks about a paycheck from this month first', () => {
    expect(firstPaydayToAsk('2026-12-12', 'biweekly', '2026-12-16')).toBe('2026-12-12');
  });

  it('waits for the next payday when the last one was last month', () => {
    expect(firstPaydayToAsk('2026-11-30', 'monthly', '2026-12-16')).toBe('2026-12-30');
    expect(firstPaydayToAsk('2026-11-27', 'weekly', '2026-12-02')).toBe('2026-12-04');
  });

  it('skips paydays that are still in an earlier month', () => {
    expect(firstPaydayToAsk('2026-11-06', 'weekly', '2026-12-02')).toBe('2026-12-04');
  });
});

describe('paydaysBetween', () => {
  it('lists paydays in the range, both ends included', () => {
    expect(paydaysBetween('2026-12-18', 'biweekly', '2027-01-15')).toEqual([
      '2026-12-18',
      '2027-01-01',
      '2027-01-15',
    ]);
  });

  it('is empty when the first payday is after the range', () => {
    expect(paydaysBetween('2027-02-01', 'monthly', '2027-01-31', 1)).toEqual([]);
  });
});
