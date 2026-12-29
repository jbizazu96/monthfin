import { emptySummary, formatMoney } from '@/lib/money';
import type { Account, Category, MonthSummary, RecurringItem } from '@/types';

import {
  carryAfterPlan,
  checkinBadge,
  checkinChoices,
  checkinMonth,
  checkinStreak,
  cleanPlan,
  debtChange,
  goalsMonthlyIn,
  behindGoals,
  keptCents,
  nextCheckinLabel,
  autoOpenCheckinFor,
  planCategories,
  planSuggestions,
  planTotals,
  recapHighlights,
  shouldOfferCheckin,
  snoozeUntil,
  suggestionButton,
  suggestionText,
} from '../logic';

const money = (cents: number) => formatMoney(cents, { whole: true });

function summary(changes: Partial<MonthSummary>): MonthSummary {
  return { ...emptySummary(), entryCount: 5, ...changes };
}

function category(id: string, name: string, order = 0): Category {
  return { id, name, kind: 'expense', icon: 'circle', order, quick: false, archived: false };
}

const food = category('food', 'Food');
const misc = category('misc', 'Misc', 1);
const rent = category('rent', 'Rent', 2);
const pay: Category = { ...category('pay', 'Paycheck'), kind: 'income' };

describe('checkinMonth', () => {
  it('looks back at this month from the 25th, else at the month before', () => {
    expect(checkinMonth('2026-11-24')).toBe('2026-10');
    expect(checkinMonth('2026-11-25')).toBe('2026-11');
    expect(checkinMonth('2027-01-03')).toBe('2026-12');
  });
});

describe('shouldOfferCheckin', () => {
  const months = { '2026-11': summary({}), '2026-10': summary({}) };
  it('offers near the end of a month and early in the next', () => {
    expect(shouldOfferCheckin('2026-11-26', [], months)).toBe(true);
    expect(shouldOfferCheckin('2026-12-04', [], months)).toBe(true);
    expect(shouldOfferCheckin('2026-12-10', [], months)).toBe(true);
  });
  it('not in the middle of a month', () => {
    expect(shouldOfferCheckin('2026-12-11', [], months)).toBe(false);
    expect(shouldOfferCheckin('2026-11-24', [], months)).toBe(false);
  });
  it('not once someone checked in, or when the month has no entries', () => {
    expect(shouldOfferCheckin('2026-11-26', ['2026-11'], months)).toBe(false);
    expect(shouldOfferCheckin('2026-09-28', [], months)).toBe(false);
    expect(shouldOfferCheckin('2026-11-26', [], { '2026-11': summary({ entryCount: 0 }) })).toBe(
      false,
    );
  });
});

describe('keptCents', () => {
  it('is income minus expenses and debt payments; savings count as kept', () => {
    expect(
      keptCents(
        summary({
          incomeCents: 832600,
          spentCents: 531000,
          debtPaidCents: 109600,
          savedCents: 5000,
        }),
      ),
    ).toBe(192000);
  });
});

describe('recapHighlights', () => {
  const planned = { food: 50000, misc: 80000, rent: 98400 };
  const base = {
    categories: [food, misc, rent, pay],
    planned,
    money,
  };

  it('names the best and the most over category, and how debt moved', () => {
    const result = recapHighlights({
      ...base,
      summary: summary({ byCategory: { food: 43900, misc: 98400, rent: 98400, pay: 900000 } }),
      debt: { nowCents: 3966300, changeCents: -109600 },
    });
    expect(result).toEqual([
      { kind: 'best', title: 'Food: $61 under plan', body: 'Your best category this month' },
      { kind: 'over', title: 'Misc: $184 over plan', body: 'You can plan for it in the next step' },
      {
        kind: 'debt',
        title: 'Debt down to $39,663',
        body: '$1,096 less than a month before',
      },
    ]);
  });

  it('skips categories with nothing logged as "best", and notes spending with no plan', () => {
    const result = recapHighlights({
      ...base,
      planned: { food: 50000 },
      summary: summary({ byCategory: { misc: 2000 } }),
      debt: null,
    });
    expect(result).toEqual([
      {
        kind: 'over',
        title: 'Misc: $20 with no plan',
        body: 'You can plan for it in the next step',
      },
    ]);
  });

  it('says when debt went up or stayed, and shows savings when there are no debts', () => {
    const up = recapHighlights({
      ...base,
      summary: summary({}),
      debt: { nowCents: 100000, changeCents: 5000 },
    });
    expect(up[0]).toMatchObject({ title: 'Debt is $1,000', body: '$50 more than a month before' });
    const same = recapHighlights({
      ...base,
      summary: summary({}),
      debt: { nowCents: 100000, changeCents: 0 },
    });
    expect(same[0]).toMatchObject({
      title: 'Debt down to $1,000',
      body: 'The same as a month before',
    });
    const fresh = recapHighlights({
      ...base,
      summary: summary({}),
      debt: { nowCents: 100000, changeCents: null },
    });
    expect(fresh[0]).toMatchObject({ title: 'Debt left: $1,000' });
    const saved = recapHighlights({ ...base, summary: summary({ savedCents: 20000 }), debt: null });
    expect(saved).toEqual([
      { kind: 'saved', title: '$200 put into savings', body: 'Money set aside for your goals' },
    ]);
    expect(recapHighlights({ ...base, summary: summary({}), debt: null })).toEqual([]);
  });
});

describe('debtChange', () => {
  const loan: Account = {
    id: 'loan',
    name: 'Car',
    type: 'debt',
    openingBalanceCents: 1000000,
    openedOn: '2026-01-05',
  };
  const card: Account = {
    ...loan,
    id: 'card',
    type: 'credit_card',
    openingBalanceCents: 50000,
    openedOn: '2026-11-10',
  };
  const savings: Account = { ...loan, id: 'sav', type: 'savings', openingBalanceCents: 0 };

  it('is null without debts', () => {
    expect(debtChange([savings], [], '2026-11')).toBeNull();
  });

  it('counts payments in the month; a debt added this month is in the total only', () => {
    const entries = [
      { type: 'debt_payment' as const, amountCents: 30000, accountId: 'loan', date: '2026-10-15' },
      { type: 'debt_payment' as const, amountCents: 40000, accountId: 'loan', date: '2026-11-15' },
    ];
    expect(debtChange([loan, card, savings], entries, '2026-11')).toEqual({
      nowCents: 1000000 - 70000 + 50000,
      changeCents: -40000,
    });
  });

  it('has no change to show when every debt is new this month', () => {
    expect(debtChange([card], [], '2026-11')).toEqual({ nowCents: 50000, changeCents: null });
  });
});

describe('planSuggestions', () => {
  const budgets = [{ id: '2026-09', plannedCents: { misc: 80000, food: 50000 } }];
  const summaries = {
    '2026-09': summary({ byCategory: { misc: 90000, food: 40000 } }),
    '2026-10': summary({ byCategory: { misc: 85000, food: 52000 } }),
    '2026-11': summary({ byCategory: { misc: 98400, food: 51000 } }),
  };
  const input = {
    categories: [food, misc, pay],
    budgets,
    summaries,
    month: '2026-11',
    nextPlan: { misc: 80000, food: 50000 },
  };

  it('suggests the average of the months over plan in a row, rounded up to $25', () => {
    expect(planSuggestions(input)).toEqual([
      { categoryId: 'food', name: 'Food', direction: 'raise', months: 2, toCents: 52500 },
      { categoryId: 'misc', name: 'Misc', direction: 'raise', months: 3, toCents: 92500 },
    ]);
  });

  it('skips a category already raised enough, under plan, or without a plan', () => {
    expect(planSuggestions({ ...input, nextPlan: { misc: 95000, food: 52500 } })).toEqual([]);
    expect(planSuggestions({ ...input, month: '2026-08' })).toEqual([]);
    expect(planSuggestions({ ...input, budgets: [] })).toEqual([]);
  });

  it('reads well', () => {
    const [foodTip, miscTip] = planSuggestions(input);
    expect(suggestionText(miscTip, 'November', money, 80000)).toBe(
      'Misc went over plan 3 months in a row. Raise it to $925?',
    );
    expect(suggestionText({ ...foodTip, months: 1 }, 'November', money, 50000)).toBe(
      'Food went over plan in November. Raise it to $525?',
    );
    expect(suggestionButton(miscTip, money)).toBe('Raise to $925');
  });

  describe('lowering', () => {
    const under = {
      ...input,
      summaries: {
        '2026-09': summary({ byCategory: { food: 40000 } }),
        '2026-10': summary({ byCategory: { food: 42010 } }),
        '2026-11': summary({ byCategory: { food: 39000 } }),
      },
      categories: [food],
    };

    it('suggests enough for the highest of 3 months under plan, rounded up to $25', () => {
      const tips = planSuggestions(under);
      expect(tips).toEqual([
        { categoryId: 'food', name: 'Food', direction: 'lower', months: 3, toCents: 42500 },
      ]);
      expect(suggestionText(tips[0], 'November', money, 50000)).toBe(
        'Food stayed under plan 3 months in a row. Lower it to $425 and free up $75?',
      );
      expect(suggestionButton(tips[0], money)).toBe('Lower to $425');
    });

    it('not when it frees up less than $25, already lowered, or a month has nothing logged', () => {
      expect(planSuggestions({ ...under, nextPlan: { food: 44000 } })).toEqual([]);
      expect(
        planSuggestions({
          ...under,
          summaries: { ...under.summaries, '2026-09': summary({ entryCount: 0 }) },
        }),
      ).toEqual([]);
      expect(
        planSuggestions({
          ...under,
          summaries: {
            '2026-09': summary({}),
            '2026-10': summary({}),
            '2026-11': summary({}),
          },
        }),
      ).toEqual([]);
    });
  });
});

describe('planCategories', () => {
  it('lists expense categories with a plan or spending first', () => {
    const list = planCategories([rent, food, misc, pay], { misc: 100 }, { food: 5 });
    expect(list.map((c) => c.id)).toEqual(['food', 'misc', 'rent']);
  });
});

describe('cleanPlan', () => {
  it('drops empty and $0 amounts', () => {
    expect(cleanPlan({ a: 100, b: null, c: 0 })).toEqual({ a: 100 });
  });
});

describe('planTotals', () => {
  const item = (
    changes: Partial<RecurringItem> & Pick<RecurringItem, 'template'>,
  ): RecurringItem => ({
    id: 'r',
    name: 'x',
    frequency: 'monthly',
    nextDate: '2026-12-01',
    remind: false,
    ...changes,
  });
  const paycheck = item({
    frequency: 'biweekly',
    nextDate: '2026-12-04',
    template: { type: 'income', amountCents: 200000, memberId: 'u1' },
  });
  const carPayment = item({
    dueDay: 15,
    nextDate: '2026-12-15',
    template: { type: 'debt_payment', amountCents: 30000, memberId: 'u1', accountId: 'loan' },
  });

  it('uses real paydays and adds debt payments due that month', () => {
    expect(
      planTotals({
        plan: { food: 50000, misc: null },
        recurring: [paycheck, carPayment],
        month: '2026-12',
        fallbackIncomeCents: 1,
      }),
    ).toEqual({
      categoriesCents: 50000,
      plannedCents: 80000,
      debtCents: 30000,
      // Dec 4 and Dec 18 (Jan 1 is next month).
      incomeCents: 400000,
      goalCents: 0,
      leftCents: 320000,
    });
  });

  it('falls back to last month’s income without paychecks', () => {
    expect(
      planTotals({
        plan: { food: 50000 },
        recurring: [],
        month: '2026-12',
        fallbackIncomeCents: 40000,
      }),
    ).toEqual({
      categoriesCents: 50000,
      plannedCents: 50000,
      debtCents: 0,
      goalCents: 0,
      incomeCents: 40000,
      leftCents: -10000,
    });
  });

  it('counts money planned for savings goals', () => {
    expect(
      planTotals({
        plan: { food: 50000 },
        recurring: [],
        month: '2026-12',
        fallbackIncomeCents: 100000,
        goalCents: 20000,
      }),
    ).toMatchObject({ plannedCents: 70000, goalCents: 20000, leftCents: 30000 });
  });
});

describe('checkinStreak', () => {
  it('counts months in a row ending with the month', () => {
    expect(checkinStreak(['2026-09', '2026-10', '2026-11', '2026-07'], '2026-11')).toBe(3);
    expect(checkinStreak(['2026-12', '2027-01'], '2027-01')).toBe(2);
    expect(checkinStreak(['2026-10'], '2026-11')).toBe(0);
  });
});

describe('checkinBadge', () => {
  it('celebrates the first check-in and 3, 6, 12, 24 in a row', () => {
    expect(checkinBadge(1)?.title).toBe('First check-in');
    expect(checkinBadge(3)).toEqual({
      title: 'Steady Planner',
      body: '3 monthly check-ins in a row',
    });
    expect(checkinBadge(6)?.title).toBe('Steady Planner');
    expect(checkinBadge(12)?.title).toBe('Steady Planner');
    expect(checkinBadge(24)?.title).toBe('Steady Planner');
    expect(checkinBadge(2)).toBeNull();
    expect(checkinBadge(18)).toBeNull();
  });
});

describe('nextCheckinLabel', () => {
  it('is the reminder day of the planned month', () => {
    expect(nextCheckinLabel('2026-12')).toBe('Dec 29');
  });
});

describe('goalsMonthlyIn', () => {
  const fund = { id: 'fund', openingBalanceCents: 0 };
  const goal = {
    type: 'save' as const,
    targetCents: 100000,
    targetDate: '2027-06',
    accountId: 'fund',
    monthlyCents: 20000,
  };
  const deposit = (amountCents: number) => ({
    type: 'savings_deposit' as const,
    amountCents,
    accountId: 'fund',
  });

  it('adds the monthly amounts of savings goals still going that month', () => {
    expect(goalsMonthlyIn([goal, { ...goal, monthlyCents: 5000 }], [fund], [], '2026-12')).toBe(
      25000,
    );
  });

  it('skips reached, past, pay-off goals and goals with no monthly amount', () => {
    expect(goalsMonthlyIn([goal], [fund], [deposit(100000)], '2026-12')).toBe(0);
    expect(goalsMonthlyIn([goal], [fund], [], '2027-07')).toBe(0);
    expect(goalsMonthlyIn([{ ...goal, type: 'pay_off' }], [fund], [], '2026-12')).toBe(0);
    expect(goalsMonthlyIn([{ ...goal, monthlyCents: undefined }], [fund], [], '2026-12')).toBe(0);
    // Starts later: nothing that month, its amount from the start month on.
    expect(goalsMonthlyIn([{ ...goal, startMonth: '2027-02' }], [fund], [], '2027-01')).toBe(0);
    expect(goalsMonthlyIn([{ ...goal, startMonth: '2027-02' }], [fund], [], '2027-02')).toBe(20000);
  });
});

describe('behindGoals', () => {
  const fund = { id: 'fund', openingBalanceCents: 0 };
  const goal = {
    id: 'g1',
    name: 'Emergency fund',
    type: 'save' as const,
    targetCents: 1000000,
    targetDate: '2027-09',
    accountId: 'fund',
    monthlyCents: 63700,
  };
  const deposit = (amountCents: number, date: string) => ({
    type: 'savings_deposit' as const,
    amountCents,
    accountId: 'fund',
    date,
  });
  const november = deposit(363000, '2026-11-15');

  it('finds a goal that got less than its amount, with the two ways on', () => {
    // $300 of $637 in December: $6,070 over Jan through Sep is $675, or Oct 2027 at $637.
    const entries = [november, deposit(30000, '2026-12-05'), deposit(50000, '2027-01-03')];
    expect(behindGoals([goal], [fund], entries, '2026-12')).toEqual([
      {
        goal,
        dueCents: 63700,
        addedCents: 30000,
        keepDateCents: 67500,
        keepMonthlyMonth: '2027-10',
      },
    ]);
  });

  it('leaves out goals on plan, reached, ending, without a plan or an account', () => {
    const full = [november, deposit(63700, '2026-12-05')];
    expect(behindGoals([goal], [fund], full, '2026-12')).toEqual([]);
    expect(behindGoals([goal], [fund], [deposit(1000000, '2026-12-01')], '2026-12')).toEqual([]);
    expect(behindGoals([{ ...goal, targetDate: '2026-12' }], [fund], [], '2026-12')).toEqual([]);
    expect(behindGoals([{ ...goal, monthlyCents: undefined }], [fund], [], '2026-12')).toEqual([]);
    expect(behindGoals([{ ...goal, type: 'pay_off' }], [fund], [], '2026-12')).toEqual([]);
    expect(behindGoals([goal], [], [], '2026-12')).toEqual([]);
    // A plan saved in cents by an older version ($1,333.34) isn't behind a $1,334 need, and
    // when both ways end the same month there's nothing to choose.
    const old = { ...goal, targetCents: 400000, targetDate: '2027-03', monthlyCents: 133334 };
    expect(behindGoals([old], [fund], [], '2026-12')).toEqual([]);
  });
});

describe('snooze', () => {
  const months = { '2026-11': summary({}) };
  it('"Later" hides the card for 2 days', () => {
    expect(snoozeUntil('2026-11-30')).toBe('2026-12-02');
    expect(shouldOfferCheckin('2026-12-01', [], months, '2026-12-02')).toBe(false);
    expect(shouldOfferCheckin('2026-12-02', [], months, '2026-12-02')).toBe(true);
  });
});

describe('checkinChoices', () => {
  it('goes back to the first month with entries, newest first', () => {
    const months = {
      '2026-09': summary({}),
      '2026-10': summary({ entryCount: 0 }),
      '2026-11': summary({}),
    };
    expect(checkinChoices('2026-12-16', months)).toEqual(['2026-11', '2026-10', '2026-09']);
  });

  it('is just the usual month with no entries at all', () => {
    expect(checkinChoices('2026-12-16', {})).toEqual(['2026-11']);
  });

  it('goes back at most a year', () => {
    const months = { '2020-01': summary({}) };
    const choices = checkinChoices('2026-12-16', months);
    expect(choices).toHaveLength(13);
    expect(choices.at(-1)).toBe('2025-11');
  });
});

describe('autoOpenCheckinFor', () => {
  const used = { '2026-12': { ...emptySummary(), entryCount: 4 } };
  it('opens last month on the first open from the 1st to the 5th', () => {
    expect(autoOpenCheckinFor('2027-01-01', [], used, null)).toBe('2026-12');
    expect(autoOpenCheckinFor('2027-01-05', [], used, '2026-11')).toBe('2026-12');
  });
  it('not after the 5th, once opened, once settled, or with no entries', () => {
    expect(autoOpenCheckinFor('2027-01-06', [], used, null)).toBeNull();
    expect(autoOpenCheckinFor('2027-01-02', [], used, '2026-12')).toBeNull();
    expect(autoOpenCheckinFor('2027-01-02', ['2026-12'], used, null)).toBeNull();
    expect(autoOpenCheckinFor('2027-01-02', [], {}, null)).toBeNull();
  });
});

describe('carryAfterPlan', () => {
  it('leaves things as they are until something is picked', () => {
    expect(carryAfterPlan(null, 30000)).toBeUndefined();
  });
  it('carries all that is left, or a typed amount', () => {
    expect(carryAfterPlan({ kind: 'all' }, 30000)).toBe(30000);
    expect(carryAfterPlan({ kind: 'amount', cents: 12500 }, 30000)).toBe(12500);
  });
  it('never carries a month that ended below zero', () => {
    expect(carryAfterPlan({ kind: 'all' }, -5000)).toBeNull();
    expect(carryAfterPlan({ kind: 'all' }, 0)).toBeNull();
  });
  it('takes a carry off with No', () => {
    expect(carryAfterPlan({ kind: 'none' }, 30000)).toBeNull();
  });
});
