import type { CategoryDraft, DebtDraft, IncomeDraft, OnboardingDraft } from '../draft';
import {
  budgetProblem,
  debtFreeEstimate,
  incomeMissing,
  incomeProblem,
  expectedMonthlyIncome,
  goalMonthly,
  goalsMonthly,
  lastPaidWindowDays,
  monthlyDebtPayments,
  monthPlan,
  nextMonthlyDate,
  onboardingReminders,
  plannedSpending,
} from '../plan';

const income = (amountCents: number | null, frequency: IncomeDraft['frequency']): IncomeDraft => ({
  key: String(amountCents),
  who: 'x',
  fixedName: true,
  amountCents,
  frequency,
  lastPaid: '2026-12-12',
});

const category = (plannedCents: number | null, checked = true): CategoryDraft => ({
  key: String(plannedCents),
  name: 'c',
  label: 'c',
  icon: 'circle',
  checked,
  plannedCents,
  quick: false,
});

// Mockup numbers: two biweekly paychecks, two debts, six categories, $5,000 emergency fund by Dec 2027.
const debts: DebtDraft[] = [
  {
    key: 'car',
    name: 'Car loan',
    type: 'debt',
    dueDay: 15,
    nextDue: '2027-01-15',
    balanceCents: 1246500,
    minPaymentCents: 35000,
    interestRate: 4.9,
  },
  {
    key: 'student',
    name: 'Student loan',
    type: 'debt',
    dueDay: 15,
    nextDue: '2027-01-15',
    balanceCents: 2112400,
    minPaymentCents: 18000,
  },
];

const draft: OnboardingDraft = {
  audience: 'couple',
  people: { partnerName: 'Maria', children: [] },
  incomes: [income(259600, 'biweekly'), income(152000, 'biweekly')],
  debts,
  noDebts: false,
  noGoals: false,
  skippedPayOffs: [],
  categories: [98400, 19000, 55000, 25000, 20000, 60000].map((c) => category(c)),
  goals: [
    {
      key: 'g1',
      kind: 'save',
      name: 'Emergency fund',
      targetCents: 500000,
      targetMonth: '2027-12',
    },
    {
      key: 'g2',
      kind: 'pay_off',
      name: 'Pay off Car loan',
      targetCents: 1246500,
      targetMonth: '2028-12',
      debtKey: 'car',
    },
  ],
  reminders: {
    enabled: true,
    daily: true,
    dailyHour: 20,
    dailyMinute: 0,
    bills: true,
    billDaysBefore: 2,
    checkin: true,
    paydays: true,
    paydayEmail: true,
    checkinEmail: true,
    winsEmail: true,
    budgetAlerts: true,
    partner: false,
    partnerMinCents: 10000,
    quiet: true,
    quietStartHour: 22,
    quietEndHour: 7,
    timeZone: '',
  },
};

describe('onboarding plan', () => {
  it('estimates monthly income from biweekly pay (about $8,918)', () => {
    expect(expectedMonthlyIncome(draft.incomes)).toBe(891800);
  });

  it('counts monthly and weekly estimates and skips empty amounts', () => {
    expect(
      expectedMonthlyIncome([
        income(300000, 'monthly'),
        income(10000, 'weekly'),
        income(null, 'weekly'),
        income(0, 'weekly'),
      ]),
    ).toBe(300000 + 43333);
  });

  it('looks back one pay period for the last paycheck', () => {
    expect(lastPaidWindowDays('weekly')).toBe(7);
    expect(lastPaidWindowDays('biweekly')).toBe(14);
    expect(lastPaidWindowDays('monthly')).toBe(31);
  });

  it('adds only checked categories with an amount', () => {
    expect(plannedSpending(draft.categories)).toBe(277400);
    expect(plannedSpending([category(5000, false), category(null)])).toBe(0);
  });

  it('adds debt minimums', () => {
    expect(monthlyDebtPayments(debts)).toBe(53000);
  });

  it('spreads a savings goal over this month through its month, and ignores pay-off goals', () => {
    expect(goalMonthly(draft.goals[0], '2026-12')).toBe(38500);
    expect(goalsMonthly(draft.goals, '2026-12')).toBe(38500);
    expect(
      goalsMonthly(
        [
          ...draft.goals,
          { key: 'g3', kind: 'save', name: 'Trip', targetCents: 120000, targetMonth: '2027-12' },
        ],
        '2026-12',
      ),
    ).toBe(38500 + 9300);
    expect(
      goalMonthly({ kind: 'pay_off', targetCents: 100, targetMonth: '2027-12' }, '2026-12'),
    ).toBe(0);
    expect(
      goalMonthly({ kind: 'save', targetCents: null, targetMonth: '2027-12' }, '2026-12'),
    ).toBe(0);
  });

  it('saves only what is still missing when something is already saved', () => {
    const goal = { kind: 'save' as const, targetCents: 120000, targetMonth: '2027-12' };
    expect(goalMonthly({ ...goal, startCents: 30000 }, '2026-12')).toBe(7000);
    // Starting in Jun 2027: $1,200 over Jun through Dec, 7 months.
    expect(goalMonthly({ ...goal, startCents: 0, startMonth: '2027-06' }, '2026-12')).toBe(17200);
    // A start month already here counts from this month.
    expect(goalMonthly({ ...goal, startCents: 0, startMonth: '2026-12' }, '2026-12')).toBe(9300);
    expect(goalMonthly({ ...goal, startCents: 0 }, '2026-12')).toBe(9300);
    expect(goalMonthly({ ...goal, startCents: 120000 }, '2026-12')).toBe(0);
  });

  it('builds the month at a glance', () => {
    expect(monthPlan(draft, '2026-12')).toEqual({
      incomeCents: 891800,
      spendingCents: 277400,
      debtCents: 53000,
      goalCents: 38500,
      leftCents: 891800 - 277400 - 53000 - 38500,
    });
  });

  it('estimates a debt-free month', () => {
    const estimate = debtFreeEstimate(debts, '2026-12');
    expect(estimate?.count).toBe(2);
    expect(estimate?.monthlyCents).toBe(53000);
    expect(estimate?.month).toMatch(/^20\d\d-\d\d$/);
    expect(debtFreeEstimate([], '2026-12')).toBeNull();
  });

  it('says when payments never cover the interest', () => {
    const stuck: DebtDraft = {
      key: 'x',
      name: 'Card',
      type: 'credit_card',
      dueDay: 15,
      nextDue: '2027-01-15',
      balanceCents: 1000000,
      minPaymentCents: 1000,
      interestRate: 24,
    };
    expect(debtFreeEstimate([stuck], '2026-12')?.month).toBeNull();
  });
});

describe('nextMonthlyDate', () => {
  it('uses this month when the day is still ahead', () => {
    expect(nextMonthlyDate('2026-12-16', 27)).toBe('2026-12-27');
    expect(nextMonthlyDate('2026-12-16', 16)).toBe('2026-12-16');
  });

  it('rolls to next month (and next year) when the day has passed', () => {
    expect(nextMonthlyDate('2026-12-16', 1)).toBe('2027-01-01');
    expect(nextMonthlyDate('2026-06-20', 1)).toBe('2026-07-01');
  });

  it('clamps to the last day of short months', () => {
    expect(nextMonthlyDate('2027-02-01', 31)).toBe('2027-02-28');
    expect(nextMonthlyDate('2027-01-31', 30)).toBe('2027-02-28');
  });
});

describe('incomeProblem (everything on a paycheck is required)', () => {
  const empty = (fixedName = true): IncomeDraft => ({
    key: 'e',
    who: fixedName ? 'Alex' : '',
    fixedName,
    amountCents: null,
    frequency: null,
    lastPaid: null,
  });

  it('needs at least one complete paycheck', () => {
    expect(incomeProblem([empty()])).toBe('none');
    expect(incomeProblem([])).toBe('none');
    expect(incomeProblem([income(200000, 'weekly'), empty()])).toBeNull();
  });

  it('refuses a paycheck that was started and not finished', () => {
    const started = { ...empty(), amountCents: 200000 };
    expect(incomeProblem([income(200000, 'weekly'), started])).toBe('incomplete');
    expect(incomeMissing(started)).toEqual(['frequency', 'lastPaid']);
    expect(incomeMissing({ ...empty(false), frequency: 'monthly' })).toEqual([
      'name',
      'amount',
      'lastPaid',
    ]);
  });

  it('counts only complete paychecks in the monthly total', () => {
    expect(expectedMonthlyIncome([{ ...empty(), amountCents: 100000 }])).toBe(0);
  });

  it('goes back a month for the last payday until how often is picked', () => {
    expect(lastPaidWindowDays(null)).toBe(31);
  });
});

describe('budgetProblem', () => {
  const rent = (dueNext: string | null, checked = true): CategoryDraft => ({
    ...category(120000, checked),
    key: 'rent',
    bill: true,
    dueNext,
  });

  it('needs at least 3 categories ticked', () => {
    expect(budgetProblem([category(1), category(2), category(3, false)])).toBe('few');
    expect(budgetProblem([category(1), category(2), category(3)])).toBeNull();
  });

  it('needs an amount on every ticked category', () => {
    expect(budgetProblem([category(1), category(2), category(null)])).toBe('amounts');
    expect(
      budgetProblem([category(1), category(2), category(3), category(null, false)]),
    ).toBeNull();
  });

  it('needs rent’s next due date while rent is ticked', () => {
    expect(budgetProblem([rent(null), category(2), category(3)])).toBe('dueDate');
    expect(budgetProblem([rent('2027-01-01'), category(2), category(3)])).toBeNull();
    expect(budgetProblem([rent(null, false), category(2), category(3), category(4)])).toBeNull();
  });
});

const DEFAULT_REMINDERS = {
  daily: true,
  dailyHour: 20,
  dailyMinute: 0,
  bills: true,
  billDaysBefore: 2,
  checkin: true,
  paydays: true,
  paydayEmail: true,
  checkinEmail: true,
  winsEmail: true,
  budgetAlerts: true,
  partner: false,
  partnerMinCents: 10000,
  quiet: true,
  quietStartHour: 22,
  quietEndHour: 7,
  timeZone: '',
};

describe('onboardingReminders', () => {
  const base = {
    ...DEFAULT_REMINDERS,
    budgetAlerts: false,
    partner: false,
    winsEmail: false,
    bills: false,
  };
  it('turns on the rest too when reminders are allowed, keeping the four as picked', () => {
    const on = onboardingReminders({ ...base, enabled: true });
    expect(on).toMatchObject({
      daily: true,
      bills: false,
      budgetAlerts: true,
      partner: true,
      paydayEmail: true,
      checkinEmail: true,
      winsEmail: true,
    });
    expect(on).not.toHaveProperty('enabled');
  });
  it('turns every phone reminder off with Not now', () => {
    expect(onboardingReminders({ ...DEFAULT_REMINDERS, enabled: false })).toMatchObject({
      daily: false,
      bills: false,
      checkin: false,
      paydays: false,
      budgetAlerts: false,
      partner: false,
      paydayEmail: true,
    });
  });
});
