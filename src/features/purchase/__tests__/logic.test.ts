import { emptySummary } from '@/lib/money';
import type { MonthSummary, PurchasePlan } from '@/types';

import {
  currentRent,
  draftFromParams,
  freedLine,
  purchaseFacts,
  draftToParams,
  savingBase,
  loanDefaults,
  monthlyFromSources,
  purchaseKind,
  purchaseLabel,
  purchaseNumbers,
  purchaseQuestions,
  purchaseSources,
  termChoices,
  suggestTrims,
  trimmedPlan,
  verdictText,
  type Trim,
} from '../logic';

const car: PurchasePlan = {
  kind: 'car',
  priceCents: 1800000,
  pay: 'mix',
  downPaymentCents: 600000,
  rateBps: 690,
  termMonths: 48,
  runningCents: 6000,
};

describe('purchaseNumbers', () => {
  it('Mix saves the down payment and borrows the rest (the mockup: about $287 a month)', () => {
    expect(purchaseNumbers(car)).toEqual({
      saveCents: 600000,
      loanCents: 1200000,
      paymentCents: 28680,
    });
  });

  it('Cash saves it all; Loan borrows it all', () => {
    expect(purchaseNumbers({ ...car, pay: 'cash' })).toEqual({
      saveCents: 1800000,
      loanCents: 0,
      paymentCents: 0,
    });
    expect(purchaseNumbers({ ...car, pay: 'loan' }).saveCents).toBe(0);
    expect(purchaseNumbers({ ...car, pay: 'loan' }).loanCents).toBe(1800000);
  });

  it('never saves more than the price', () => {
    expect(purchaseNumbers({ ...car, downPaymentCents: 9999999 }).loanCents).toBe(0);
  });
});

describe('kinds and loan suggestions', () => {
  it('uses the Loan calculator suggestions for the kind', () => {
    expect(loanDefaults('car')).toEqual({ apr: 7, termMonths: 60 });
    expect(loanDefaults('trip').termMonths).toBeGreaterThan(0);
    expect(termChoices('car')).toEqual([36, 48, 60, 72]);
  });

  it('falls back to Other for an unknown kind', () => {
    expect(purchaseKind('boat' as never).kind).toBe('other');
  });

  it('labels a purchase goal with its kind and month', () => {
    expect(purchaseLabel(car, '2027-06')).toBe('Car · June 2027');
  });
});

describe('verdictText', () => {
  const base = {
    share: 0.52,
    monthlyCents: 100000,
    saveCents: 600000,
    pay: 'mix' as const,
    startMonth: '2027-01',
    betterMonth: null,
  };

  it('says yes with a plan, like the mockup', () => {
    expect(verdictText({ ...base, level: 'doable' })).toEqual({
      badge: 'Doable',
      title: 'Yes, with a plan',
      body: 'Set aside $1,000 a month from January for the $6,000 down payment.',
    });
  });

  it('says comfortably, and explains a full loan', () => {
    expect(verdictText({ ...base, level: 'comfortable', pay: 'cash' }).body).toBe(
      'Set aside $1,000 a month from January for it.',
    );
    expect(verdictText({ ...base, level: 'comfortable', saveCents: 0 }).body).toBe(
      'Nothing to save first. The loan payment fits in a usual month.',
    );
  });

  it('is a gentle not yet when tight, with a better month when there is one', () => {
    expect(verdictText({ ...base, level: 'tight', share: 1.4, betterMonth: '2027-12' })).toEqual({
      badge: 'Tight',
      title: 'Not yet',
      body: 'It takes more than you usually have left. December 2027 works better.',
    });
    expect(verdictText({ ...base, level: 'tight', share: 0.9 }).title).toBe(
      'Yes, if things stay steady',
    );
    expect(verdictText({ ...base, level: 'tight', share: 0.9 }).body).toContain(
      'A lower price or a later month would help.',
    );
  });
});

describe('trims', () => {
  const month = (byCategory: Record<string, number>): MonthSummary => ({
    ...emptySummary(),
    entryCount: 3,
    byCategory,
  });
  const categories = [
    { id: 'eat', name: 'Eating out', kind: 'expense' as const, archived: false },
    { id: 'misc', name: 'Misc', kind: 'expense' as const, archived: false },
    { id: 'food', name: 'Food', kind: 'expense' as const, archived: false },
    { id: 'old', name: 'Old', kind: 'expense' as const, archived: true },
    { id: 'pay', name: 'Paycheck', kind: 'income' as const, archived: false },
  ];
  const plan = { eat: 31000, misc: 98000, food: 60000, old: 50000, pay: 10000 };
  const summaries = {
    '2026-10': month({ eat: 40000, misc: 98000, food: 30000, old: 90000 }),
    '2026-11': month({ eat: 36000, misc: 96000, food: 30000, old: 90000 }),
    '2026-12': month({ eat: 0, misc: 0 }), // this month: not counted
  };

  it('suggests 15% off categories that use all their plan, biggest overspender first', () => {
    expect(suggestTrims({ categories, plan, summaries, currentMonth: '2026-12' })).toEqual([
      { categoryId: 'eat', name: 'Eating out', planCents: 31000, trimmedCents: 27000, cents: 4000 },
      { categoryId: 'misc', name: 'Misc', planCents: 98000, trimmedCents: 84000, cents: 14000 },
    ]);
  });

  it('suggests nothing without a finished month', () => {
    expect(suggestTrims({ categories, plan, summaries: {}, currentMonth: '2026-12' })).toEqual([]);
  });

  const trims: Trim[] = [
    { categoryId: 'eat', name: 'Eating out', planCents: 31000, trimmedCents: 21000, cents: 10000 },
    { categoryId: 'misc', name: 'Misc', planCents: 98000, trimmedCents: 83000, cents: 15000 },
  ];

  it('takes it all from money left over when that is comfortable', () => {
    expect(purchaseSources(50000, 194000, trims)).toEqual({ fromLeftCents: 50000, trims: [] });
    expect(purchaseSources(150000, 194000, [])).toEqual({ fromLeftCents: 150000, trims: [] });
    expect(purchaseSources(150000, -5000, [])).toEqual({ fromLeftCents: 0, trims: [] });
  });

  it('adds trims otherwise, like the mockup: $750 + $100 + $150 = $1,000', () => {
    const sources = purchaseSources(100000, 194000, trims);
    expect(sources).toEqual({ fromLeftCents: 75000, trims });
    expect(monthlyFromSources(sources, { eat: true, misc: true })).toBe(100000);
    expect(monthlyFromSources(sources, { eat: false, misc: true })).toBe(90000);
  });

  it('offers only the trims it needs', () => {
    expect(purchaseSources(8000, 10000, trims)).toEqual({ fromLeftCents: 0, trims: [trims[0]] });
  });

  it('builds the trimmed plan from the ones that are on', () => {
    expect(trimmedPlan({ eat: 31000, food: 60000 }, trims, { eat: true })).toEqual({
      eat: 21000,
      food: 60000,
    });
    expect(trimmedPlan({ eat: 31000 }, trims, {})).toBeNull();
  });
});

describe('route params', () => {
  it('round-trips the draft', () => {
    const draft = { name: 'Family car', month: '2027-06', plan: car };
    expect(draftFromParams(draftToParams(draft))).toEqual(draft);
  });

  it('carries the start month, and counts saving from it', () => {
    const draft = { name: 'Family car', month: '2027-06', start: '2027-02', plan: car };
    expect(draftFromParams(draftToParams(draft))).toEqual(draft);
    expect(draftFromParams({ ...draftToParams(draft), start: 'soon' })?.start).toBeUndefined();
    // Saving counts from the month before the start: Feb 2027 itself is saved in.
    expect(savingBase(draft, '2026-12')).toBe('2027-01');
    // A start month already here or past: this month is saved in.
    expect(savingBase({ start: '2026-11' }, '2026-12')).toBe('2026-11');
    // No start month (older plans): from next month, as before.
    expect(savingBase({}, '2026-12')).toBe('2026-12');
  });

  it('refuses broken params', () => {
    const params = draftToParams({ name: 'Family car', month: '2027-06', plan: car });
    expect(draftFromParams({ ...params, kind: 'boat' })).toBeNull();
    expect(draftFromParams({ ...params, price: '0' })).toBeNull();
    expect(draftFromParams({ ...params, month: 'June' })).toBeNull();
    expect(draftFromParams({ ...params, name: '' })).toBeNull();
    expect(draftFromParams({ ...params, down: '-5', rate: 'x' })?.plan.downPaymentCents).toBe(0);
  });
});

describe('purchaseQuestions', () => {
  const car = { name: 'Car', priceCents: 2_000_000, month: '2027-06', pay: 'cash' as const };

  it('asks general questions until a price and month are known', () => {
    expect(purchaseQuestions('new', { name: 'Car', priceCents: null, month: '2027-06' })).toEqual(
      expect.arrayContaining([
        'How do I plan for a big purchase?',
        'Is it better to pay cash or take a loan?',
        'How much can I save each month?',
      ]),
    );
  });

  it('carries the purchase on step 1', () => {
    expect(purchaseQuestions('new', car)[0]).toBe(
      'I want to buy Car for $20,000 by June 2027. Can I afford it?',
    );
  });

  it('asks about cutting back for cash and about a loan otherwise', () => {
    expect(purchaseQuestions('check', car)).toEqual(
      expect.arrayContaining([
        'I want to buy Car for $20,000 by June 2027. Can I afford it?',
        'How can I be ready for Car ($20,000) sooner?',
        'Where can I cut back to save for Car?',
      ]),
    );
    expect(purchaseQuestions('check', { ...car, pay: 'mix', name: ' ' })[2]).toBe(
      'Should I take a loan for this purchase ($20,000) or save for it?',
    );
  });

  it('talks about the monthly saving on step 2', () => {
    expect(purchaseQuestions('plan', { ...car, monthlyCents: 45_000 })).toEqual(
      expect.arrayContaining([
        'How can I stick to saving $450 a month for Car?',
        'Where can I cut back to save $450 a month?',
        'How will saving $450 a month change my budget?',
      ]),
    );
    expect(purchaseQuestions('plan', { ...car, monthlyCents: 0 })).toHaveLength(5);
  });
});

const home: PurchasePlan = {
  kind: 'home',
  priceCents: 25000000,
  pay: 'mix',
  downPaymentCents: 5000000,
  rateBps: 650,
  termMonths: 360,
  runningCents: 40000,
  freedCents: 100000,
};

describe('a home and the rent that stops', () => {
  const categories = [
    { id: 'rent', kind: 'expense' as const, icon: 'house', archived: false },
    { id: 'food', kind: 'expense' as const, icon: 'shopping-cart', archived: false },
  ];
  const bill = (categoryId: string, amountCents: number) => ({
    frequency: 'monthly' as const,
    template: { type: 'expense' as const, amountCents, categoryId, memberId: 'u' },
  });

  it('finds the rent from the Rent bill, else its plan', () => {
    expect(currentRent(categories, [bill('food', 5000), bill('rent', 100000)], {})).toBe(100000);
    expect(currentRent(categories, [], { rent: 75000 })).toBe(75000);
    expect(currentRent(categories, [], {})).toBeNull();
    expect(currentRent([categories[1]], [bill('food', 5000)], {})).toBeNull();
  });

  it('says how the rent pays for the home', () => {
    expect(
      freedLine({
        freedCents: 100000,
        availableAfterCents: 170000,
        afterCents: 150000,
        leftAfterCents: 20000,
      }),
    ).toBe(
      'Your $1,000 rent stops when you move, so about $1,700 a month is free for the home’s $1,500 a month. That leaves about $200 a month.',
    );
    expect(
      freedLine({
        freedCents: 100000,
        availableAfterCents: 170000,
        afterCents: 200000,
        leftAfterCents: -30000,
      }),
    ).toContain('still about $300 a month more than is free');
    expect(
      freedLine({ freedCents: 0, availableAfterCents: 1, afterCents: 1, leftAfterCents: 0 }),
    ).toBeNull();
  });

  it('keeps the rent through the route params, for a home only', () => {
    const draft = { name: 'Our new home', month: '2028-08', plan: home };
    expect(draftFromParams(draftToParams(draft))).toEqual(draft);
  });

  it('tells Coach the whole plan', () => {
    expect(purchaseFacts(home)).toBe(
      'I’d put $50,000 down and borrow the rest: $1,264 a month at 6.5% for 30 years. Plus about $400 a month to run it. My $1,000 rent stops when I move.',
    );
    expect(purchaseFacts({ ...home, pay: 'cash', freedCents: 0, runningCents: 0 })).toBe(
      'I’d pay cash.',
    );
    expect(purchaseFacts({ ...home, pay: 'loan' }, false)).toContain(
      'I’d borrow all of it: a loan for 30 years.',
    );
    expect(purchaseFacts(undefined)).toBe('');
    expect(
      purchaseQuestions('check', {
        name: 'Our new home',
        priceCents: home.priceCents,
        month: '2028-08',
        pay: 'mix',
        plan: home,
      })[0],
    ).toContain('My $1,000 rent stops when I move.');
  });
});
