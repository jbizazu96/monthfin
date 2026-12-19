import { emptySummary } from '@/lib/money/summary';
import type { MonthSummary } from '@/types';

import { COACH_SUMMARY_MAX_CHARS } from '../constants';
import {
  buildCoachSummary,
  daysLeftInMonth,
  debtPlanLine,
  type CoachSummaryInput,
} from '../summary';

const december: MonthSummary = {
  ...emptySummary(),
  incomeCents: 680000,
  spentCents: 411100,
  debtPaidCents: 85000,
  savedCents: 40000,
  entryCount: 42,
  byCategory: {},
};

const base: CoachSummaryInput = {
  today: '2026-12-18',
  month: '2026-12',
  totals: december,
  categories: [
    { name: 'Eating out', actualCents: 14000, plannedCents: 20000 },
    { name: 'Food', actualCents: 61200, plannedCents: 50000 },
    { name: 'Car', actualCents: 18800, plannedCents: 18800 },
    { name: 'Gifts', actualCents: 5000, plannedCents: 0 },
    { name: 'Unused', actualCents: 0, plannedCents: 0 },
  ],
  debts: [{ name: 'Car loan', balanceCents: 1189200, apr: 4.9, monthlyCents: 35000 }],
  savings: [{ name: 'Emergency fund', balanceCents: 100000 }],
  goals: [
    {
      name: 'Emergency fund',
      type: 'save',
      doneCents: 100000,
      targetCents: 500000,
      targetMonth: '2027-12',
    },
    {
      name: 'Pay off car',
      type: 'pay_off',
      doneCents: 70000,
      targetCents: 1259200,
      targetMonth: '2028-12',
    },
  ],
  pastMonths: [{ month: '2026-11', summary: { ...december, savedCents: 30000 } }],
  debtPlan: 'Snowball, +$200 a month, debt-free May 2028 (17 months)',
};

describe('daysLeftInMonth', () => {
  it('counts today and the days after it', () => {
    expect(daysLeftInMonth('2026-12-18')).toBe(14);
    expect(daysLeftInMonth('2027-02-28')).toBe(1);
    expect(daysLeftInMonth('2028-02-01')).toBe(29);
  });
});

describe('buildCoachSummary', () => {
  it('writes the month in plain text', () => {
    const text = buildCoachSummary(base);
    expect(text).toContain('December 2026 has 14 days left');
    expect(text).toContain(
      'This month: income $6,800; spending $4,961 (expenses $4,111, debt payments $850); saved $400; money left $1,439.00.',
    );
    expect(text).toContain('Debt payoff plan: Snowball, +$200 a month');
    expect(text).toContain('- Car loan: $11,892 at 4.9%, pays $350/mo');
    expect(text).toContain('Savings (total $1,000):');
    expect(text).toContain('- Emergency fund: $1,000 of $5,000 saved, by Dec 2027');
    expect(text).toContain('- Pay off car: $700 of $12,592 paid off, by Dec 2028');
    expect(text).toContain(
      '- Nov 2026: income $6,800, spending $4,961, saved $300, left over $1,839',
    );
    expect(text.length).toBeLessThanOrEqual(COACH_SUMMARY_MAX_CHARS);
  });

  it('puts over-plan categories first and skips empty ones', () => {
    const lines = buildCoachSummary(base).split('\n');
    const start = lines.indexOf('Spending by category this month (actual vs plan):');
    expect(lines.slice(start + 1, start + 5)).toEqual([
      '- Food: $612 of $500 plan ($112 over)',
      '- Car: $188 of $188 plan',
      '- Eating out: $140 of $200 plan',
      '- Gifts: $50 (no plan)',
    ]);
    expect(lines.join('\n')).not.toContain('Unused');
  });

  it('says what is missing when there is little data', () => {
    const text = buildCoachSummary({
      ...base,
      totals: null,
      categories: [],
      debts: [],
      savings: [],
      goals: [],
      pastMonths: [],
      debtPlan: null,
    });
    expect(text).toContain('This month: nothing logged yet.');
    expect(text).toContain('No spending plan is set for this month.');
    expect(text).toContain('No finished month with entries yet.');
    expect(text).toContain('Debts: none.');
    expect(text).toContain('Savings: none yet.');
    expect(text).not.toContain('Goals:');
    expect(buildCoachSummary({ ...base, totals: emptySummary() })).toContain('nothing logged yet');
  });

  it('mentions new debt and debts without a rate or payment', () => {
    const text = buildCoachSummary({
      ...base,
      totals: { ...december, newDebtCents: 250000 },
      debts: [{ name: 'Percy (IOU)', balanceCents: 60000, monthlyCents: 0 }],
    });
    expect(text).toContain('New debt taken this month: $2,500.');
    expect(text).toContain('- Percy (IOU): $600\n');
  });

  it('shortens long names and caps long lists', () => {
    const many = Array.from({ length: 15 }, (_, i) => ({
      name: `Category ${i}`,
      actualCents: 1000 * (i + 1),
      plannedCents: 0,
    }));
    const text = buildCoachSummary({
      ...base,
      categories: [
        {
          name: 'A very long category name that someone typed',
          actualCents: 99999,
          plannedCents: 0,
        },
        ...many,
      ],
    });
    expect(text).toContain('- A very long category name tha…: $1,000 (no plan)');
    expect(text).toContain('- and 4 more');
  });

  const twelveMonths = Array.from({ length: 12 }, (_, i) => ({
    month: `2025-${String(12 - i).padStart(2, '0')}`,
    summary: december,
  }));

  it('looks back 12 months with MonthFin Pro when there is room', () => {
    const text = buildCoachSummary({ ...base, pastMonths: twelveMonths });
    expect(text.match(/^- \w{3} \d{4}: income/gm)).toHaveLength(12);
    expect(text).toContain('- Jan 2025: income');
  });

  it('trims lists to stay under the limit, then cuts as a last resort', () => {
    const long = (n: number) => 'x'.repeat(28) + n;
    const big: CoachSummaryInput = {
      ...base,
      categories: Array.from({ length: 12 }, (_, i) => ({
        name: long(i),
        actualCents: 100,
        plannedCents: 50,
      })),
      debts: Array.from({ length: 8 }, (_, i) => ({
        name: long(i),
        balanceCents: 1,
        apr: 9.99,
        monthlyCents: 1,
      })),
      savings: Array.from({ length: 6 }, (_, i) => ({ name: long(i), balanceCents: 1 })),
      goals: Array.from({ length: 6 }, (_, i) => ({
        name: long(i),
        type: 'save' as const,
        doneCents: 1,
        targetCents: 2,
        targetMonth: '2027-01',
      })),
      pastMonths: twelveMonths,
    };
    const text = buildCoachSummary({ ...big, debtPlan: 'p'.repeat(900) });
    expect(text.length).toBeLessThanOrEqual(COACH_SUMMARY_MAX_CHARS);
    expect(text).toMatch(/- and \d+ more/);
    expect(text).toContain('Debts (total');
    // Months past the usual 3 went first.
    expect(text.match(/^- \w{3} \d{4}: income/gm)).toHaveLength(3);

    const huge = buildCoachSummary({ ...big, debtPlan: 'y'.repeat(4000) });
    expect(huge.length).toBe(COACH_SUMMARY_MAX_CHARS);
    expect(huge.endsWith('…')).toBe(true);
  });
});

describe('entry notes', () => {
  it('says notes are not shared when the person did not turn them on', () => {
    expect(buildCoachSummary(base)).toContain('Entry notes: not shared.');
  });

  it('lists the biggest entries of over-plan categories, with their notes', () => {
    const text = buildCoachSummary({
      ...base,
      entries: [
        { categoryName: 'Food', amountCents: 25000, note: 'Birthday   "party" food' },
        { categoryName: 'Food', amountCents: 9000 },
        { categoryName: 'Food', amountCents: 8000, note: 'x'.repeat(60) },
        { categoryName: 'Food', amountCents: 100, note: 'too small to list' },
        { categoryName: 'Eating out', amountCents: 14000, note: 'under plan, not listed' },
      ],
    });
    expect(text).not.toContain('Entry notes:');
    expect(text).toContain(
      'Biggest entries in categories over plan this month (amount and note, typed by the household):',
    );
    expect(text).toContain(`- Food: $250 "Birthday 'party' food"`);
    expect(text).toContain('- Food: $90 (no note)');
    expect(text).toContain(`- Food: $80 "${'x'.repeat(39)}…"`);
    expect(text).not.toContain('too small');
    expect(text).not.toContain('under plan');
  });

  it('says so when notes are on but nothing is over plan', () => {
    const text = buildCoachSummary({
      ...base,
      categories: [{ name: 'Food', actualCents: 100, plannedCents: 500 }],
      entries: [{ categoryName: 'Food', amountCents: 100, note: 'milk' }],
    });
    expect(text).toContain('Entry notes: shared, but no category is over its plan this month.');
    expect(text).not.toContain('milk');
  });

  it('drops entries first when the summary is too long', () => {
    const categories = Array.from({ length: 12 }, (_, i) => ({
      name: `Category number ${i} with a long name`,
      actualCents: 90000,
      plannedCents: 10000,
    }));
    const entries = categories.flatMap((c) =>
      [1, 2, 3].map((n) => ({ categoryName: c.name, amountCents: n * 1000, note: 'n'.repeat(40) })),
    );
    const text = buildCoachSummary({ ...base, categories, entries });
    expect(text.length).toBeLessThanOrEqual(COACH_SUMMARY_MAX_CHARS);
    expect(text).toContain('Biggest entries');
    expect(text).toMatch(/- and \d+ more/);
    expect(text).toContain('Category number 11');
  });
});

describe('debtPlanLine', () => {
  it('describes the saved payoff plan', () => {
    expect(debtPlanLine('Snowball', 20000, '2028-05', '2026-12')).toBe(
      'Snowball, +$200 a month, debt-free May 2028 (17 months)',
    );
    expect(debtPlanLine('Avalanche', 0, null, '2026-12')).toBe(
      'Avalanche, no extra, payments do not cover the interest yet',
    );
  });
});
