import type { MonthSummary } from '@/types';

import {
  affordLevel,
  checkAffordability,
  firstDoableMonth,
  monthlyToSave,
  monthsToSave,
  readyMonth,
  savingMilestones,
  usualMoneyLeft,
} from '../affordability';
import { emptySummary } from '../summary';

/** A month with this income and expenses (money left = income - spent). */
function month(incomeCents: number, spentCents: number, entryCount = 5): MonthSummary {
  return { ...emptySummary(), incomeCents, spentCents, entryCount };
}

describe('usualMoneyLeft', () => {
  it('averages the last 6 finished months with entries, not this month', () => {
    const summaries = {
      '2026-04': month(500000, 100000), // 7 months back: left out
      '2026-05': month(400000, 200000),
      '2026-06': month(400000, 200000),
      '2026-07': month(400000, 300000),
      '2026-08': month(400000, 300000),
      '2026-09': month(0, 0, 0), // nothing logged: left out
      '2026-10': month(400000, 200000),
      '2026-11': month(400000, 200000),
      '2026-12': month(900000, 0), // this month: left out
    };
    // 2026-05..08 and 10..11: 200k, 200k, 100k, 100k, 200k, 200k -> 1,000,000 / 6
    expect(usualMoneyLeft(summaries, '2026-12')).toEqual({ averageCents: 166667, months: 6 });
  });

  it('is zero months with no finished month', () => {
    expect(usualMoneyLeft({ '2026-12': month(1, 0) }, '2026-12')).toEqual({
      averageCents: 0,
      months: 0,
    });
  });
});

describe('saving months', () => {
  it('counts from next month through the target month', () => {
    expect(monthsToSave('2026-12', '2027-06')).toBe(6);
    expect(monthsToSave('2026-12', '2026-12')).toBe(1);
  });

  it('rounds the monthly amount up to whole dollars', () => {
    expect(monthlyToSave(600000, 6)).toBe(100000);
    expect(monthlyToSave(100001, 3)).toBe(33400);
    expect(monthlyToSave(0, 6)).toBe(0);
    expect(monthlyToSave(5000, 0)).toBe(5000);
  });

  it('finds the month the savings are complete', () => {
    expect(readyMonth(600000, 100000, '2026-12')).toBe('2027-06');
    expect(readyMonth(600000, 75000, '2026-12')).toBe('2027-08');
    expect(readyMonth(0, 0, '2026-12')).toBe('2026-12');
    expect(readyMonth(600000, 0, '2026-12')).toBeNull();
  });

  it('dates each milestone', () => {
    expect(savingMilestones(600000, 100000, '2026-12')).toEqual([
      { share: 0.25, month: '2027-02' },
      { share: 0.5, month: '2027-03' },
      { share: 0.75, month: '2027-05' },
      { share: 1, month: '2027-06' },
    ]);
    expect(savingMilestones(0, 100000, '2026-12')).toEqual([]);
    expect(savingMilestones(600000, 0, '2026-12')).toEqual([]);
  });
});

describe('affordLevel', () => {
  it('is comfortable under 40%, doable under 75%, otherwise tight', () => {
    expect(affordLevel(0.39)).toBe('comfortable');
    expect(affordLevel(0.4)).toBe('doable');
    expect(affordLevel(0.74)).toBe('doable');
    expect(affordLevel(0.75)).toBe('tight');
  });
});

describe('checkAffordability', () => {
  const base = { usualLeftCents: 194000, committedCents: 0, paymentCents: 0, runningCents: 0 };

  it('counts the rent that stops after buying a home, but not while saving', () => {
    // $700 left a month, $1,000 rent now, a $1,500 home payment after moving.
    const home = {
      usualLeftCents: 70000,
      committedCents: 0,
      saveCents: 0,
      months: 12,
      paymentCents: 150000,
      runningCents: 0,
    };
    expect(checkAffordability(home).share).toBeGreaterThan(1);
    const freed = checkAffordability({ ...home, freedCents: 100000 });
    expect(freed.availableAfterCents).toBe(170000);
    expect(freed.leftAfterCents).toBe(20000);
    expect(freed.share).toBeCloseTo(150000 / 170000, 5);
    expect(freed.level).toBe('tight');
    // Saving the down payment happens while the rent is still paid.
    const saving = checkAffordability({ ...home, saveCents: 600000, freedCents: 100000 });
    expect(saving.monthlyCents).toBe(50000);
    expect(saving.share).toBeCloseTo(150000 / 170000, 5);
    const bigSave = checkAffordability({ ...home, saveCents: 960000, freedCents: 100000 });
    expect(bigSave.share).toBeCloseTo(80000 / 70000, 5);
    // Nothing free at all.
    expect(checkAffordability({ ...home, usualLeftCents: -100000, freedCents: 50000 }).share).toBe(
      Infinity,
    );
  });

  it('matches the mockup: $6,000 down by June is doable at $1,000 a month', () => {
    const result = checkAffordability({
      ...base,
      saveCents: 600000,
      months: 6,
      paymentCents: 28700,
      runningCents: 6000,
    });
    expect(result.monthlyCents).toBe(100000);
    expect(result.share).toBeCloseTo(0.515, 3);
    expect(result.level).toBe('doable');
    expect(result.leftAfterCents).toBe(194000 - 34700);
  });

  it('counts other goals first', () => {
    const result = checkAffordability({
      ...base,
      saveCents: 300000,
      months: 6,
      committedCents: 94000,
    });
    expect(result.availableCents).toBe(100000);
    expect(result.share).toBe(0.5);
  });

  it('uses the payment after buying when it is bigger (a full loan)', () => {
    const result = checkAffordability({ ...base, saveCents: 0, months: 6, paymentCents: 50000 });
    expect(result.monthlyCents).toBe(0);
    expect(result.share).toBeCloseTo(50000 / 194000);
  });

  it('is tight when nothing is usually left', () => {
    const none = { ...base, usualLeftCents: -1000, saveCents: 100000, months: 2 };
    expect(checkAffordability(none).share).toBe(Infinity);
    expect(checkAffordability(none).level).toBe('tight');
    expect(checkAffordability({ ...none, saveCents: 0 }).share).toBe(0);
  });
});

describe('firstDoableMonth', () => {
  it('moves later until it is no longer tight', () => {
    const input = { ...{ usualLeftCents: 100000, committedCents: 0 }, saveCents: 600000 };
    // $6,000 at most $749 a month -> 9 months (Sept 2027 from Dec 2026)
    expect(
      firstDoableMonth({ ...input, paymentCents: 0, runningCents: 0 }, '2026-12', '2027-03'),
    ).toBe('2027-09');
  });

  it('gives up when even far away it stays tight', () => {
    expect(
      firstDoableMonth(
        {
          saveCents: 100000,
          usualLeftCents: 0,
          committedCents: 0,
          paymentCents: 0,
          runningCents: 0,
        },
        '2026-12',
        '2027-01',
        3,
      ),
    ).toBeNull();
  });
});
