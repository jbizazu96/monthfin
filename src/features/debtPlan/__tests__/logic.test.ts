import type { Account, Entry, RecurringItem } from '@/types';

import {
  compareNote,
  debtGone,
  debtSegments,
  downToGo,
  extraHeadline,
  debtInPlan,
  firstWin,
  focusPayment,
  monthsAway,
  nextWin,
  nextWinText,
  payoffQuestions,
  planDebts,
  planSteps,
  planTags,
  rolloverCents,
  runStrategy,
  strategyInfo,
  type StrategyResult,
} from '../logic';

function account(partial: Partial<Account> & Pick<Account, 'id'>): Account {
  return {
    name: partial.id,
    type: 'debt',
    openingBalanceCents: 0,
    openedOn: '2026-01-01',
    ...partial,
  };
}

function entry(partial: Partial<Entry>): Entry {
  return {
    id: Math.random().toString(),
    type: 'debt_payment',
    amountCents: 0,
    date: '2026-12-01',
    month: '2026-12',
    memberId: 'u',
    createdAt: null,
    updatedAt: null,
    ...partial,
  };
}

// Small IOU with no interest, a high-rate card, and a big low-rate loan.
const percy = account({
  id: 'percy',
  name: 'Percy',
  openingBalanceCents: 60000,
  minPaymentCents: 0,
});
const amazon = account({
  id: 'amazon',
  name: 'Amazon card',
  type: 'credit_card',
  openingBalanceCents: 340000,
  interestRate: 24.9,
  minPaymentCents: 9500,
});
const car = account({
  id: 'car',
  name: 'Car loan',
  openingBalanceCents: 1189200,
  interestRate: 4.9,
  minPaymentCents: 35000,
});
const savings = account({ id: 'fund', type: 'savings', openingBalanceCents: 1000 });
const accounts = [percy, amazon, car, savings];
const noRecurring: RecurringItem[] = [];

describe('strategyInfo', () => {
  it('names each strategy', () => {
    expect(strategyInfo('avalanche').name).toBe('Avalanche');
    expect(strategyInfo('snowball').rule).toBe('Smallest balance first');
  });
});

describe('planDebts', () => {
  it('keeps debts with money owed, biggest first, with their monthly payment', () => {
    const paidPercy = entry({ accountId: 'percy', amountCents: 60000 });
    const debts = planDebts(accounts, [paidPercy], noRecurring);
    expect(debts.map((d) => d.account.id)).toEqual(['car', 'amazon']);
    expect(debts[0]).toMatchObject({ balanceCents: 1189200, monthlyCents: 35000 });
  });
});

describe('rolloverCents', () => {
  const paidPercy = entry({ accountId: 'percy', amountCents: 60000, date: '2027-02-01' });
  const withMin = account({ ...percy, minPaymentCents: 30000 });

  it('counts payments of debts paid off since the plan started', () => {
    expect(rolloverCents([withMin, amazon], [paidPercy], noRecurring, '2026-12-17')).toBe(30000);
  });

  it('ignores debts paid off before the plan, and debts still owed', () => {
    expect(rolloverCents([withMin, amazon], [paidPercy], noRecurring, '2027-03-01')).toBe(0);
    expect(rolloverCents([withMin], [], noRecurring, '2026-01-01')).toBe(0);
  });
});

describe('runStrategy', () => {
  const debts = planDebts(accounts, [], noRecurring);

  it('returns null without debts or when payments never get ahead', () => {
    expect(runStrategy([], 'snowball', 0, '2026-12')).toBeNull();
    const stuck = planDebts([account({ id: 'x', openingBalanceCents: 1000 })], [], noRecurring);
    expect(runStrategy(stuck, 'snowball', 0, '2026-12')).toBeNull();
  });

  it('snowball goes smallest first, avalanche highest rate first', () => {
    const snow = runStrategy(debts, 'snowball', 20000, '2026-12');
    const ava = runStrategy(debts, 'avalanche', 20000, '2026-12');
    expect(snow?.order.map((d) => d.account.id)).toEqual(['percy', 'amazon', 'car']);
    expect(ava?.order.map((d) => d.account.id)).toEqual(['amazon', 'car', 'percy']);
    // $600 at $200 extra a month: gone in 3 months.
    expect(snow?.order[0].payoffMonth).toBe('2027-03');
    expect(snow?.firstWinMonth).toBe('2027-03');
    expect(ava!.interestCents).toBeLessThanOrEqual(snow!.interestCents);
    expect(snow?.debtFreeMonth).toBe(
      snow?.order
        .map((d) => d.payoffMonth)
        .sort()
        .at(-1),
    );
    // Each debt's line ends at 0 in its payoff month.
    expect(snow?.order[0].ahead).toEqual([40000, 20000, 0]);
    for (const d of snow!.order) {
      expect(d.ahead.at(-1)).toBe(0);
      expect(d.ahead).toHaveLength(monthsAway('2026-12', d.payoffMonth));
    }
  });
});

describe('planSteps', () => {
  const two = planDebts(
    [
      account({ id: 'card', name: 'Card', openingBalanceCents: 50000, minPaymentCents: 5000 }),
      account({ id: 'car', name: 'Car', openingBalanceCents: 300000, minPaymentCents: 15000 }),
    ],
    [],
    noRecurring,
  );

  it('moves the money to the next debt each time one is paid off', () => {
    const snow = runStrategy(two, 'snowball', 20000, '2026-12')!;
    // $400 a month in all: $250 on the card and $150 on the car, then all $400 on the car.
    expect(planSteps(snow, 20000, '2026-12')).toEqual([
      {
        from: null,
        to: '2027-02',
        months: 2,
        focus: { name: 'Card', cents: 25000 },
        others: [{ name: 'Car', cents: 15000 }],
        paidOff: ['Card'],
      },
      {
        from: '2027-03',
        to: '2027-09',
        months: 7,
        focus: { name: 'Car', cents: 40000 },
        others: [],
        paidOff: ['Car'],
      },
    ]);
  });

  it('lists a debt paid off on its own payments in the step it ends, and skips $0 payments', () => {
    const ava = runStrategy(planDebts(accounts, [], noRecurring), 'avalanche', 20000, '2026-12')!;
    const steps = planSteps(ava, 20000, '2026-12');
    expect(steps[0].focus.name).toBe('Amazon card');
    expect(steps[0].others.map((o) => o.name)).toEqual(['Car loan']);
    expect(steps.flatMap((s) => s.paidOff).sort()).toEqual(['Amazon card', 'Car loan', 'Percy']);
    expect(steps.reduce((sum, s) => sum + s.months, 0)).toBe(
      monthsAway('2026-12', ava.debtFreeMonth),
    );
    expect(steps.at(-1)?.to).toBe(ava.debtFreeMonth);
  });
});

describe('debtInPlan', () => {
  const snow = runStrategy(planDebts(accounts, [], noRecurring), 'snowball', 20000, '2026-12')!;

  it('gives the first debt its own payment plus all the extra', () => {
    expect(debtInPlan(snow, 'percy', 20000)).toEqual({
      place: 1,
      payoffMonth: '2027-03',
      ahead: [40000, 20000, 0],
      nowCents: 20000,
      afterName: null,
    });
  });

  it('gives a later debt its own payment and names the one before it', () => {
    const next = debtInPlan(snow, 'amazon', 20000);
    expect(next).toMatchObject({ place: 2, nowCents: 9500, afterName: 'Percy' });
  });

  it('is null for a debt not in the plan', () => {
    expect(debtInPlan(snow, 'gone', 20000)).toBeNull();
  });
});

function result(partial: Partial<StrategyResult>): StrategyResult {
  return {
    strategy: 'snowball',
    order: [],
    debtFreeMonth: '2029-10',
    interestCents: 371800,
    firstWinMonth: '2027-02',
    ...partial,
  };
}

describe('extraHeadline', () => {
  const base = result({ debtFreeMonth: '2030-05', interestCents: 490300 });

  it('says what the extra buys', () => {
    expect(extraHeadline(20000, result({}), base)).toBe(
      '+$200 a month: 7 months sooner, $1,185 less interest.',
    );
    expect(
      extraHeadline(10000, result({ debtFreeMonth: '2030-04', interestCents: 490300 }), base),
    ).toBe('+$100 a month: 1 month sooner.');
    expect(extraHeadline(10000, base, base)).toBe('+$100 a month: about the same finish line.');
  });

  it('handles no extra, and plans that only work with the extra', () => {
    expect(extraHeadline(0, base, base)).toMatch(/^Just what you pay now/);
    expect(extraHeadline(10000, result({}), null)).toBe(
      '+$100 a month makes it work: debt-free by Oct 2029.',
    );
    expect(extraHeadline(0, null, null)).toMatch(/don’t get ahead/);
  });
});

describe('compareNote', () => {
  const debt = (id: string) => ({
    ...planDebts([account({ id, openingBalanceCents: 1 })], [], noRecurring)[0],
    payoffMonth: '2027-01',
    ahead: [],
  });
  const a = debt('a');
  const b = debt('b');
  const snow = result({ order: [a, b] });

  it('is empty when a plan does not work', () => {
    expect(compareNote(null, snow)).toBeNull();
  });

  it('says when both plans are the same', () => {
    expect(compareNote(snow, result({ strategy: 'avalanche', order: [a, b] }))).toMatch(
      /same order/,
    );
  });

  it('gives the honest trade-off', () => {
    const ava = result({
      strategy: 'avalanche',
      order: [b, a],
      interestCents: 365700,
      firstWinMonth: '2027-06',
    });
    expect(compareNote(snow, ava)).toBe(
      'Same finish line. Avalanche saves $61. Snowball gets your first win 4 months sooner.',
    );
    expect(
      compareNote(snow, {
        ...ava,
        debtFreeMonth: '2029-12',
        interestCents: 380000,
        firstWinMonth: '2027-01',
      }),
    ).toBe(
      'Snowball finishes 2 months sooner. Snowball saves $82. Avalanche gets your first win 1 month sooner.',
    );
    expect(compareNote(snow, { ...ava, debtFreeMonth: '2029-09' })).toMatch(
      /^Avalanche finishes 1 month sooner/,
    );
    expect(compareNote(snow, { ...ava, interestCents: 371800, firstWinMonth: '2027-02' })).toBe(
      'Same finish line. Pick the one that feels right.',
    );
  });
});

describe('next win', () => {
  const debts = planDebts(accounts, [], noRecurring);
  const snow = runStrategy(debts, 'snowball', 20000, '2026-12')!;

  it('pays the focus debt its own payment plus the extra', () => {
    expect(focusPayment(snow, 20000)).toBe(20000);
    expect(focusPayment(snow, 100000)).toBe(100000);
  });

  it('names the next win and where the money goes after', () => {
    expect(nextWinText(snow, 20000, '2026-12')).toEqual({
      win: 'Percy paid off in March',
      then: 'Then its $200 a month rolls into Amazon card.',
    });
    const one = runStrategy(planDebts([car], [], noRecurring), 'snowball', 0, '2026-12')!;
    const text = nextWinText(one, 0, '2026-12');
    expect(text.win).toMatch(/^Car loan paid off in [A-Z][a-z]+ \d{4}$/);
    expect(text.then).toBe('That’s the last one.');
  });

  it('names a debt that finishes first on its own payments, and where its payment goes', () => {
    // Avalanche puts the extra on the card, but a small loan finishes first on its own.
    const small = account({
      id: 'small',
      name: 'Small loan',
      openingBalanceCents: 20000,
      minPaymentCents: 10000,
    });
    const debts2 = planDebts([small, amazon], [], noRecurring);
    const ava = runStrategy(debts2, 'avalanche', 1000, '2026-12')!;
    expect(ava.order[0].account.id).toBe('amazon');
    expect(firstWin(ava).account.id).toBe('small');
    expect(nextWinText(ava, 1000, '2026-12')).toEqual({
      win: 'Small loan paid off in February',
      then: 'Then its $100 a month rolls into Amazon card.',
    });
    const win = nextWin(
      { strategy: 'avalanche', extraCents: 1000, startedOn: '2026-12-01' },
      [small, amazon],
      [],
      noRecurring,
      '2026-12',
    );
    expect(win).toMatchObject({ name: 'Small loan', monthsAway: 2 });
  });

  it('counts months away', () => {
    expect(monthsAway('2026-12', '2027-02')).toBe(2);
    expect(monthsAway('2026-12', '2026-10')).toBe(0);
  });
});

describe('debtSegments', () => {
  it('sizes each debt by what it started at and fills what is paid', () => {
    const paid = entry({ accountId: 'percy', amountCents: 30000 });
    const segments = debtSegments(accounts, [paid]);
    expect(segments.map((s) => s.id)).toEqual(['percy', 'amazon', 'car']);
    expect(segments[0]).toEqual({ id: 'percy', weight: 60000, filled: 0.5 });
  });

  it('can follow a given order and skips empty debts', () => {
    const empty = account({ id: 'empty' });
    expect(
      debtSegments([...accounts, empty], [], ['car', 'gone', 'empty']).map((s) => s.id),
    ).toEqual(['car']);
  });

  it('counts a debt that grew past where it started as not paid', () => {
    const more = entry({ type: 'new_debt', accountId: 'percy', amountCents: 10000 });
    expect(debtSegments([percy], [more])[0]).toEqual({ id: 'percy', weight: 70000, filled: 0 });
    const zero = account({ id: 'z', openingBalanceCents: 0 });
    const grew = entry({ type: 'adjustment', accountId: 'z', amountCents: 500 });
    expect(debtSegments([zero], [grew])[0].filled).toBe(1);
  });
});

describe('downToGo', () => {
  it('counts in words', () => {
    expect(downToGo(1, 4)).toBe('One down, four to go.');
    expect(downToGo(11, 12)).toBe('11 down, 12 to go.');
    expect(downToGo(5, 0)).toBe('That was the last one. You’re debt-free!');
  });
});

describe('debtGone', () => {
  const percyMin = account({ ...percy, minPaymentCents: 30000 });
  const paidPercy = entry({ accountId: 'percy', amountCents: 60000, date: '2027-02-01' });
  const all = [percyMin, amazon, car];

  it('rolls the freed payment into the next debt of the plan', () => {
    const gone = debtGone({
      account: percyMin,
      accounts: all,
      entries: [paidPercy],
      recurring: noRecurring,
      plan: { strategy: 'snowball', extraCents: 0, startedOn: '2026-12-17' },
      currentMonth: '2027-02',
    });
    expect(gone).toMatchObject({ total: 3, left: 2, freedCents: 30000 });
    expect(gone.next).toMatchObject({ name: 'Amazon card', monthlyCents: 39500 });
    expect(gone.debtFreeMonth).not.toBeNull();
  });

  it('without a plan it only says what is free now', () => {
    const gone = debtGone({
      account: percyMin,
      accounts: all,
      entries: [paidPercy],
      recurring: noRecurring,
      plan: null,
      currentMonth: '2027-02',
    });
    expect(gone.next).toBeNull();
    expect(gone.debtFreeMonth).not.toBeNull();
  });

  it('the last debt leaves nothing next', () => {
    const gone = debtGone({
      account: percyMin,
      accounts: [percyMin],
      entries: [paidPercy],
      recurring: noRecurring,
      plan: { strategy: 'avalanche', extraCents: 10000, startedOn: '2026-12-17' },
      currentMonth: '2027-02',
    });
    expect(gone).toMatchObject({ total: 1, left: 0, next: null, debtFreeMonth: null });
  });
});

describe('nextWin', () => {
  const plan = { strategy: 'snowball' as const, extraCents: 20000, startedOn: '2026-12-17' };

  it('names the debt to focus on and the months until it is gone', () => {
    const win = nextWin(plan, accounts, [], noRecurring, '2026-12');
    expect(win).toMatchObject({ name: 'Percy', monthsAway: 3 });
    expect(win?.detail).toMatch(/^Snowball plan · debt-free [A-Z][a-z]{2} \d{4}$/);
  });

  it('is null when nothing is owed', () => {
    expect(nextWin(plan, [savings], [], noRecurring, '2026-12')).toBeNull();
  });
});

describe('payoffQuestions', () => {
  it('asks how much extra until an amount is picked', () => {
    expect(payoffQuestions({ kind: 'compare', extraCents: null })).toEqual(
      expect.arrayContaining([
        'Snowball or avalanche: which is better for my debts?',
        'How much extra should I put toward my debts each month?',
        'Which debt should I pay off first, and why?',
      ]),
    );
    expect(payoffQuestions({ kind: 'compare', extraCents: 20_000 })[1]).toBe(
      'What changes if I pay $200 extra a month on my debts?',
    );
  });

  it('carries the plan shown', () => {
    const order = {
      kind: 'order' as const,
      strategy: 'avalanche' as const,
      extraCents: 10_000,
      debtFreeMonth: '2028-08',
      focusName: 'Credit card',
    };
    expect(payoffQuestions(order)).toEqual(
      expect.arrayContaining([
        'With the Avalanche plan and $100 extra a month, I’d be debt-free in August 2028. How can I get there sooner?',
        'Why is Credit card first in my Avalanche plan?',
        'How can I stay on track with my Avalanche plan?',
      ]),
    );
    expect(payoffQuestions({ ...order, extraCents: 0 })[0]).toBe(
      'With the Avalanche plan, I’d be debt-free in August 2028. How can I get there sooner?',
    );
  });

  it('celebrates a debt gone, and being debt-free', () => {
    const gone = { kind: 'gone' as const, name: 'Car loan', freedCents: 15_000, debtsLeft: 2 };
    expect(payoffQuestions(gone)[0]).toBe(
      'I just paid off Car loan! What should I do with the $150 a month I was paying on it?',
    );
    expect(payoffQuestions({ ...gone, freedCents: 0 })[0]).toBe(
      'I just paid off Car loan! What should I focus on next?',
    );
    expect(payoffQuestions({ ...gone, debtsLeft: 0 })).toEqual(
      expect.arrayContaining([
        'I’m debt-free! What should I do with the money I was paying on debts?',
        'How do I stay debt-free?',
        'What should I save for next?',
      ]),
    );
  });
});

describe('payoffQuestions on a debt page', () => {
  const debt = {
    kind: 'debt' as const,
    name: 'Car loan',
    balanceCents: 930_000,
    ratePercent: 6.9,
    monthlyCents: 45_000,
    payoffMonth: '2028-08',
    planName: 'Avalanche',
  };

  it('carries the balance, rate, pace and plan', () => {
    expect(payoffQuestions(debt)).toEqual(
      expect.arrayContaining([
        'I owe $9,300 on Car loan at 6.9% a year. At this pace it’s paid off in August 2028. How can I pay it off sooner?',
        'What if I paid more than $450 a month on Car loan?',
        'Why does Car loan come where it does in my Avalanche plan?',
      ]),
    );
  });

  it('asks about the pay-off goal when the pace misses it', () => {
    expect(payoffQuestions({ ...debt, goal: { month: '2027-12', neededCents: 103_900 } })[0]).toBe(
      'I owe $9,300 on Car loan at 6.9% a year. My goal is to pay it off by December 2027, which needs about $1,039 a month. How can I get there?',
    );
  });

  it('works without a rate, a pace or a plan', () => {
    expect(
      payoffQuestions({
        ...debt,
        ratePercent: null,
        monthlyCents: 0,
        payoffMonth: null,
        planName: null,
      }),
    ).toEqual(
      expect.arrayContaining([
        'I owe $9,300 on Car loan. How can I start paying it down?',
        'How much should I pay each month on Car loan?',
        'Should I pay off Car loan first, or my other debts?',
      ]),
    );
  });
});

describe('planTags', () => {
  const result = (partial: Partial<StrategyResult>): StrategyResult => ({
    strategy: 'snowball',
    order: [],
    debtFreeMonth: '2028-01',
    interestCents: 100_000,
    firstWinMonth: '2027-03',
    ...partial,
  });

  it('gives each plan what it wins', () => {
    const tags = planTags(
      result({ interestCents: 120_000, firstWinMonth: '2027-02' }),
      result({ strategy: 'avalanche', interestCents: 100_000, firstWinMonth: '2027-06' }),
    );
    expect(tags).toEqual({ snowball: ['firstWin'], avalanche: ['lessInterest'] });
  });

  it('marks the plan that finishes sooner, both ways', () => {
    expect(
      planTags(result({ debtFreeMonth: '2027-12' }), result({ strategy: 'avalanche' })).snowball,
    ).toEqual(['sooner']);
    const other = planTags(
      result({ interestCents: 90_000, firstWinMonth: '2027-05' }),
      result({ strategy: 'avalanche', debtFreeMonth: '2027-11', firstWinMonth: '2027-03' }),
    );
    expect(other).toEqual({ snowball: ['lessInterest'], avalanche: ['sooner', 'firstWin'] });
  });

  it('gives nothing for a tie, a few cents apart or a plan that cannot finish', () => {
    expect(planTags(result({ interestCents: 100_050 }), result({ strategy: 'avalanche' }))).toEqual(
      {
        snowball: [],
        avalanche: [],
      },
    );
    expect(planTags(null, result({}))).toEqual({ snowball: [], avalanche: [] });
  });
});
