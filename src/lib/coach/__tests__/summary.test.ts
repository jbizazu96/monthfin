import { addMonthsToKey, setDateLanguage } from '@/lib/money/dates';
import { setMoneyLanguage } from '@/lib/money/format';
import { emptySummary } from '@/lib/money/summary';
import type { MonthSummary } from '@/types';

import { COACH_SUMMARY_MAX_CHARS } from '../constants';
import {
  buildCoachSummary,
  daysLeftInMonth,
  debtPlanLine,
  type CoachSummaryInput,
  yearLines,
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
      monthDueCents: 31000,
      monthAddedCents: 10000,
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
    expect(text).toContain('- Car loan: $11,892 at 4.9%, set $350/mo');
    expect(text).toContain('Savings (total $1,000):');
    expect(text).toContain(
      '- Emergency fund: $1,000 of $5,000 saved, by Dec 2027; this month needs $310, $100 added',
    );
    expect(text).toContain('- Pay off car: $700 of $12,592 paid off, by Dec 2028');
    const done = buildCoachSummary({
      ...base,
      goals: [{ ...base.goals[0], monthDueCents: 31000, monthAddedCents: 40000 }],
    });
    expect(done).toContain('this month needs $310, $400 added (done for this month)');
    const none = buildCoachSummary({
      ...base,
      goals: [{ ...base.goals[0], monthDueCents: 31000, monthAddedCents: undefined }],
    });
    expect(none).toContain('this month needs $310, $0 added');
    const later = buildCoachSummary({
      ...base,
      goals: [{ ...base.goals[0], startMonth: '2027-03' }],
    });
    expect(later).toContain('by Dec 2027; saving starts Mar 2027');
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
    expect(text).toContain('- Percy (IOU): $600, no set payment\n');
  });

  it('gives each debt what is really paid and its date, as Activity shows them', () => {
    const text = buildCoachSummary({
      ...base,
      debtFreeMonth: '2029-03',
      debts: [
        {
          name: 'Car loan',
          balanceCents: 585000,
          apr: 10,
          monthlyCents: 15000,
          paidCents: 30000,
          paidOffPercent: 2,
          debtFreeMonth: '2029-03',
        },
        {
          name: 'Visa',
          balanceCents: 147000,
          monthlyCents: 3000,
          paidCents: null,
          paidOffPercent: 0,
          debtFreeMonth: null,
        },
      ],
    });
    expect(text).toContain('Debts (total $7,320; all paid off by Mar 2029 at what');
    expect(text).toContain('each: balance, rate, set monthly payment, average really paid');
    expect(text).toContain(
      '- Car loan: $5,850 at 10%, set $150/mo, really paid $300/mo, 2% paid off, debt-free Mar 2029',
    );
    expect(text).toContain(
      '- Visa: $1,470, set $30/mo, really paid: no finished month yet, 0% paid off, no debt-free date at this pace',
    );
    expect(buildCoachSummary({ ...base, debtFreeMonth: null })).toContain(
      'no all-paid-off date at what is really paid',
    );
  });

  it('lists the saved plan as steps', () => {
    const text = buildCoachSummary({
      ...base,
      debtPlanSteps: [
        {
          from: null,
          to: '2027-08',
          months: 8,
          focus: { name: 'Credit card', cents: 23000 },
          others: [{ name: 'Car loan', cents: 15000 }],
          paidOff: ['Credit card'],
        },
        {
          from: '2027-09',
          to: '2028-10',
          months: 14,
          focus: { name: 'Car loan', cents: 38000 },
          others: [],
          paidOff: ['Car loan'],
        },
      ],
    });
    expect(text).toContain('Debt payoff plan steps (the same total every month;');
    expect(text).toContain(
      '- Step 1, now to Aug 2027 (8 months): $230/mo on Credit card; keep $150/mo on Car loan; Credit card paid off Aug 2027',
    );
    expect(text).toContain(
      '- Step 2, Sep 2027 to Oct 2028 (14 months): $380/mo on Car loan; Car loan paid off Oct 2028',
    );
    // No real payments to compare: no check line.
    expect(text).not.toContain('Now vs the plan');
  });

  it('says whether what is really paid follows the plan, and why a debt has no date', () => {
    const steps = [
      {
        from: null,
        to: '2027-07',
        months: 7,
        focus: { name: 'Credit card', cents: 23000 },
        others: [{ name: 'Car loan', cents: 15000 }],
        paidOff: ['Credit card'],
      },
    ];
    const debts = [
      { name: 'Car loan', balanceCents: 585000, monthlyCents: 15000, paidCents: 30000 },
      { name: 'Credit card', balanceCents: 147000, monthlyCents: 3000, paidCents: 3000 },
    ];
    expect(buildCoachSummary({ ...base, debts, debtPlanSteps: steps })).toContain(
      "- Now vs the plan's step 1: Credit card: plan $230/mo, really paid $30/mo; Car loan: plan $150/mo, really paid $300/mo (not following the plan yet)",
    );
    const following = debts.map((d) => ({
      ...d,
      paidCents: d.name === 'Car loan' ? 15000 : 23000,
    }));
    expect(buildCoachSummary({ ...base, debts: following, debtPlanSteps: steps })).toContain(
      '(they follow the plan)',
    );
    expect(
      buildCoachSummary({
        ...base,
        debts: [
          { name: 'Loan', balanceCents: 100, monthlyCents: 0, paidCents: 0, debtFreeMonth: null },
        ],
      }),
    ).toContain('no debt-free date: nothing paid in the last 3 months');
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

  it('adds up each calendar year with its most spent-on categories', () => {
    const lines = yearLines(
      [
        { month: '2026-11', summary: { ...december, byCategory: { a: 40000, b: 0 } } },
        { month: '2025-03', summary: { ...december, byCategory: { a: 10000, c: 20000, x: 5 } } },
      ],
      '2026-12',
      { ...december, byCategory: { a: 1000 } },
      { a: 'Groceries', b: 'Gas', c: 'Rent' },
    );
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/^- 2026 \(2 months logged, so far\): income /);
    expect(lines[0]).toContain('most spent on Groceries $410');
    expect(lines[0]).not.toContain('Gas');
    expect(lines[1]).toMatch(/^- 2025 \(1 month logged\)/);
    expect(lines[1]).toContain('most spent on Rent $200, Groceries $100');
    // No names, no categories; nothing logged this month leaves it out.
    expect(yearLines([{ month: '2024-01', summary: december }], '2026-12', null)[0]).not.toContain(
      'most spent',
    );
  });

  it('keeps every month when there is room, and trims months older than 12 first', () => {
    const years = Array.from({ length: 36 }, (_, i) => ({
      month: addMonthsToKey('2026-11', -i),
      summary: december,
    }));
    const all = buildCoachSummary({ ...base, pastMonths: years });
    expect(all.match(/^- \w{3} \d{4}: income/gm)).toHaveLength(36);
    expect(all).toContain('- 2024 (12 months logged)');
    const tight = buildCoachSummary({ ...base, pastMonths: years, debtPlan: 'p'.repeat(4500) });
    expect(tight.length).toBeLessThanOrEqual(COACH_SUMMARY_MAX_CHARS);
    const kept = tight.match(/^- \w{3} \d{4}: income/gm) ?? [];
    expect(kept.length).toBeGreaterThanOrEqual(12);
    expect(kept.length).toBeLessThan(36);
    expect(tight).toContain('(older months: see Years)');
    expect(tight).toContain('- 2023 (');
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
      coming: {
        bills: Array.from({ length: 10 }, (_, i) => ({
          name: long(i),
          date: '2026-12-20',
          amountCents: 100,
          late: false,
        })),
        paydays: [],
      },
    };
    const text = buildCoachSummary({ ...big, debtPlan: 'p'.repeat(6700) });
    expect(text.length).toBeLessThanOrEqual(COACH_SUMMARY_MAX_CHARS);
    expect(text).toMatch(/- and \d+ more/);
    expect(text).toContain('Debts (total');
    // The months go down to 3 last, and the year totals stay.
    expect(text.match(/^- \w{3} \d{4}: income/gm)).toHaveLength(3);
    expect(text).toContain('- 2025 (12 months logged)');

    const huge = buildCoachSummary({ ...big, debtPlan: 'y'.repeat(9000) });
    expect(huge.length).toBe(COACH_SUMMARY_MAX_CHARS);
    expect(huge.endsWith('…')).toBe(true);
  });
});

describe('entry notes', () => {
  it('says notes are not included when no entries are given', () => {
    expect(buildCoachSummary(base)).toContain('Entry notes: not included.');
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

describe('still to come this month', () => {
  const coming = {
    bills: [
      { name: 'Rent', date: '2026-12-28', amountCents: 125000, late: false },
      { name: 'Phone', date: '2026-12-15', amountCents: 9000, late: true },
    ],
    paydays: ['2026-12-19', '2026-12-31'],
  };

  it('lists bills not paid yet by date, paydays without amounts, and money left after bills', () => {
    const text = buildCoachSummary({ ...base, coming });
    expect(text).toContain(
      'Paydays still to come this month: Dec 19, Dec 31 (no amount: pay changes).',
    );
    // $1,439.00 left - $1,340 of bills.
    expect(text).toContain(
      'Money left after the bills not paid yet: $99.00 (paydays to come not counted).',
    );
    expect(text).toContain(
      'Bills not paid yet this month (total $1,340, due date, name, usual amount):\n- Dec 15 (late): Phone $90\n- Dec 28: Rent $1,250',
    );
  });

  it('says when nothing is left to come', () => {
    const text = buildCoachSummary({ ...base, coming: { bills: [], paydays: [] } });
    expect(text).toContain('Paydays still to come this month: none.');
    expect(text).toContain('Bills not paid yet this month: none.');
    expect(text).not.toContain('Money left after the bills');
  });

  it('gives no money left after bills before anything is logged', () => {
    const text = buildCoachSummary({ ...base, totals: null, coming });
    expect(text).toContain('Bills not paid yet this month (total $1,340');
    expect(text).not.toContain('Money left after the bills');
  });

  it('says nothing about them when they are not given', () => {
    expect(buildCoachSummary(base)).not.toContain('Paydays');
  });
});

describe('language', () => {
  afterEach(() => {
    setMoneyLanguage('en');
    setDateLanguage('en');
  });

  it('stays in English when the app is in French, so askCoach can read the amounts', () => {
    setMoneyLanguage('fr');
    setDateLanguage('fr');
    const text = buildCoachSummary({
      ...base,
      coming: {
        bills: [{ name: 'Rent', date: '2026-12-28', amountCents: 125000, late: false }],
        paydays: [],
      },
    });
    expect(text).toContain('December 2026 has 14 days left');
    expect(text).toContain('money left $1,439.00.');
    expect(text).toContain('- Dec 28: Rent $1,250');
    expect(text).toContain('by Dec 2027');
    expect(text).not.toMatch(/\u00a0\$|décembre/i);
  });
});

describe('patterns from the Calendar and Trends', () => {
  it('writes no-spend days, the weekday, biggest changes and extra-payday months', () => {
    const text = buildCoachSummary({
      ...base,
      patterns: {
        noSpend: { days: 8, lastMonthDays: 5 },
        weekday: { day: 6, share: 0.342 },
        changes: [
          { name: 'Gas', month: '2026-11', lastCents: 14000, usualCents: 18000 },
          { name: 'Food', month: '2026-11', lastCents: 61200, usualCents: 50000 },
        ],
        extraPaydays: [
          { count: 3, months: ['2027-05', '2027-10'] },
          { count: 5, months: ['2027-01'] },
        ],
      },
    });
    expect(text).toContain(
      [
        "Patterns (from Activity's Calendar and Trends):",
        '- Days with nothing spent this month so far: 8 (5 in all of Nov 2026).',
        '- Weekday pattern (everyday spending, this month and the 2 before): Saturdays hold 34%.',
        '- Biggest changes in Nov 2026 against the usual (average of up to 3 months before): Gas $140 vs usual $180 ($40 less); Food $612 vs usual $500 ($112 more).',
        '- A paycheck paid every 2 weeks, 3 paydays in: May 2027, Oct 2027 (this month and the next 11).',
        '- A paycheck paid weekly, 5 paydays in: Jan 2027 (this month and the next 11).',
      ].join('\n'),
    );
  });

  it('says when there is nothing to note', () => {
    const text = buildCoachSummary({
      ...base,
      patterns: {
        noSpend: { days: 0, lastMonthDays: null },
        weekday: null,
        changes: [],
        extraPaydays: [],
      },
    });
    expect(text).toContain('- Days with nothing spent this month so far: 0.');
    expect(text).toContain('- Weekday pattern: no weekday stands out (or too few entries yet).');
    expect(text).toContain('- Biggest changes in the last finished month: none worth noting.');
    expect(text).toContain(
      '- Months with an extra payday: none (no paycheck every week or every 2 weeks).',
    );
  });

  it('leaves out what is not known', () => {
    expect(buildCoachSummary({ ...base, patterns: {} })).not.toContain('Patterns');
    expect(buildCoachSummary(base)).not.toContain('Patterns');
  });
});
