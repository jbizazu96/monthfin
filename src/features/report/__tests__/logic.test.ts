import type { MonthSummary } from '@/types';

import {
  buildMonthReport,
  escapeHtml,
  monthReportHtml,
  reportFileName,
  reportHeadline,
  type MonthReportInput,
} from '../logic';

const summary = (over: Partial<MonthSummary> = {}): MonthSummary => ({
  incomeCents: 500000,
  spentCents: 300000,
  savedCents: 50000,
  debtPaidCents: 40000,
  newDebtCents: 0,
  byCategory: { food: 60000, rent: 200000, fun: 40000, pay: 500000 },
  entryCount: 20,
  ...over,
});

const input = (over: Partial<MonthReportInput> = {}): MonthReportInput => ({
  month: '2026-12',
  householdName: 'Our <home>',
  madeOn: '2026-12-19',
  summary: summary(),
  previous: summary({ incomeCents: 400000 }),
  categories: [
    { id: 'rent', name: 'Rent', kind: 'expense' },
    { id: 'food', name: 'Food', kind: 'expense' },
    { id: 'fun', name: 'Fun', kind: 'expense' },
    { id: 'gifts', name: 'Gifts', kind: 'expense' },
    { id: 'pay', name: 'Paycheck', kind: 'income' },
    { id: 'side', name: 'Side job', kind: 'income' },
  ],
  planned: { rent: 200000, food: 50000, fun: 50000 },
  entries: [
    { type: 'expense', amountCents: 200000, date: '2026-12-01', categoryId: 'rent', note: 'Rent' },
    { type: 'expense', amountCents: 9000, date: '2026-12-03', categoryId: 'food', note: '' },
    { type: 'expense', amountCents: 9000, date: '2026-12-09', categoryId: 'food', note: 'Market' },
    { type: 'income', amountCents: 500000, date: '2026-12-05', categoryId: 'pay' },
    { type: 'expense', amountCents: 500, date: '2026-12-10' },
    { type: 'expense', amountCents: 400, date: '2026-12-11', categoryId: 'fun' },
    { type: 'expense', amountCents: 300, date: '2026-12-12', categoryId: 'fun' },
    { type: 'expense', amountCents: 200, date: '2026-12-13', categoryId: 'fun' },
  ],
  debts: [
    { name: 'Car loan', leftCents: 800000, debtFreeMonth: '2028-03' },
    { name: 'Card', leftCents: 0, debtFreeMonth: '2026-12' },
    { name: 'Store card', leftCents: 50000, debtFreeMonth: null },
  ],
  goals: [
    { name: 'Trip', doneCents: 30000, targetCents: 120000, kind: 'save' },
    { name: 'Car', doneCents: 0, targetCents: 0, kind: 'pay_off' },
  ],
  ...over,
});

describe('buildMonthReport', () => {
  it('gathers the month in category order', () => {
    const report = buildMonthReport(input());
    expect(report.categories).toEqual([
      { name: 'Rent', plannedCents: 200000, spentCents: 200000, state: 'at' },
      { name: 'Food', plannedCents: 50000, spentCents: 60000, state: 'over' },
      { name: 'Fun', plannedCents: 50000, spentCents: 40000, state: 'under' },
    ]);
    expect(report.plannedTotalCents).toBe(300000);
    expect(report.income).toEqual([{ name: 'Paycheck', amountCents: 500000 }]);
    // 500,000 - (300,000 + 40,000) - 50,000
    expect(report.leftCents).toBe(110000);
    expect(report.previousLeftCents).toBe(10000);
  });

  it('lists the five biggest expenses, newest first on a tie', () => {
    const top = buildMonthReport(input()).topExpenses;
    expect(top.map((e) => e.amountCents)).toEqual([200000, 9000, 9000, 500, 400]);
    expect(top[1]).toEqual({
      date: '2026-12-09',
      category: 'Food',
      note: 'Market',
      amountCents: 9000,
    });
    expect(top[2].note).toBe('');
    expect(top[3].category).toBe('Other');
  });

  it('handles a month with nothing in it', () => {
    const report = buildMonthReport(
      input({ summary: undefined, previous: summary({ entryCount: 0 }), entries: [] }),
    );
    expect(report.categories).toEqual([
      { name: 'Rent', plannedCents: 200000, spentCents: 0, state: 'under' },
      { name: 'Food', plannedCents: 50000, spentCents: 0, state: 'under' },
      { name: 'Fun', plannedCents: 50000, spentCents: 0, state: 'under' },
    ]);
    expect(report.leftCents).toBe(0);
    expect(report.previousLeftCents).toBeNull();
    expect(report.topExpenses).toEqual([]);
  });

  it('marks spending without a plan', () => {
    const report = buildMonthReport(input({ planned: {} }));
    expect(report.categories.every((c) => c.state === 'none')).toBe(true);
    expect(report.plannedTotalCents).toBe(0);
  });
});

describe('reportHeadline', () => {
  it('says how the month went, calmly', () => {
    expect(reportHeadline(buildMonthReport(input()))).toBe(
      'You kept $1,100 after spending and saving. 2 of 3 planned categories stayed within plan.',
    );
    expect(reportHeadline(buildMonthReport(input({ planned: { rent: 300000 } })))).toBe(
      'You kept $1,100 after spending and saving. Every planned category stayed within its plan.',
    );
    expect(
      reportHeadline(
        buildMonthReport(input({ planned: {}, summary: summary({ incomeCents: 0 }) })),
      ),
    ).toBe('You spent $3,900 more than came in.');
  });
});

describe('monthReportHtml', () => {
  it('escapes what people typed and colors by the budget rule', () => {
    const html = monthReportHtml(buildMonthReport(input()));
    expect(html).toContain('Our &lt;home&gt; · monthly report');
    expect(html).not.toContain('Our <home>');
    expect(html).toContain('<h1>December 2026</h1>');
    expect(html).toContain('$100 over');
    expect(html).toContain('of $500');
    expect(html).toContain('Paid off by March 2028');
    expect(html).toContain('Payoff date: not yet');
    expect(html).toContain('Paid off</div>');
    expect(html).toContain('$300 saved');
    expect(html).toContain('$0 paid');
    expect(html).toContain('Last month: $100');
    expect(html).toContain('incl. $400 debt payments');
    expect(html).toContain('<h2>Debts</h2>');
    expect(html).toContain('Made with MonthFin on December 19, 2026');
  });

  it('leaves out empty sections and labels today’s balances on an earlier month', () => {
    const html = monthReportHtml(
      buildMonthReport(
        input({
          month: '2026-10',
          summary: summary({ debtPaidCents: 0, byCategory: {}, incomeCents: 0 }),
          previous: undefined,
          planned: {},
          entries: [],
          debts: [{ name: 'Car loan', leftCents: 800000, debtFreeMonth: '2028-03' }],
          goals: [],
        }),
      ),
    );
    expect(html).toContain('No spending or plans this month.');
    expect(html).not.toContain('<h2>Money in</h2>');
    expect(html).not.toContain('<h2>Biggest expenses</h2>');
    expect(html).not.toContain('<h2>Goals');
    expect(html).not.toContain('Last month');
    expect(html).toContain('<h2>Debts today</h2>');
  });

  it('shows a plan-free total row without "of"', () => {
    const html = monthReportHtml(buildMonthReport(input({ planned: {} })));
    expect(html).toContain('no plan');
    expect(html).toContain('<h2>Biggest expenses</h2>');
  });
});

it('names the file after the month', () => {
  expect(reportFileName('2026-12')).toBe('MonthFin December 2026.pdf');
});

it('escapes HTML', () => {
  expect(escapeHtml(`<a href="x">Tom & Jerry's</a>`)).toBe(
    '&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;',
  );
});
