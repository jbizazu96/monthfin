import type { Account, Entry, RecurringItem } from '@/types';

import {
  balanceMonths,
  debtPaymentsIn,
  debtRows,
  monthlyPayment,
  paidSinceDate,
  paymentCoversBill,
  paymentResult,
  paymentsFor,
  repeatFrom,
  repeatingPayment,
  shortDate,
  whatIfs,
} from '../logic';

const car: Account = {
  id: 'car',
  name: 'Car loan',
  type: 'debt',
  openingBalanceCents: 100000,
  openedOn: '2026-10-05',
  minPaymentCents: 10000,
};
const card: Account = {
  id: 'card',
  name: 'Visa',
  type: 'credit_card',
  openingBalanceCents: 50000,
  openedOn: '2026-10-05',
};
const fund: Account = {
  id: 'fund',
  name: 'Fund',
  type: 'savings',
  openingBalanceCents: 0,
  openedOn: '2026-10-05',
};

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

const bill: RecurringItem = {
  id: 'r',
  name: 'Car loan',
  template: { type: 'debt_payment', amountCents: 20000, accountId: 'car', memberId: 'u' },
  frequency: 'monthly',
  dueDay: 27,
  nextDate: '2026-12-27',
  remind: true,
};

describe('repeating payments', () => {
  it('finds the repeat for a debt and the monthly payment', () => {
    expect(repeatingPayment([bill], 'car')).toBe(bill);
    expect(repeatingPayment([bill], 'card')).toBeUndefined();
    expect(monthlyPayment(car, [bill])).toBe(20000);
    expect(monthlyPayment(car, [])).toBe(10000);
    expect(monthlyPayment(card, [])).toBe(0);
  });

  it('makes a repeat from a payment date', () => {
    expect(repeatFrom('2026-12-27')).toEqual({ dueDay: 27, nextDate: '2027-01-27' });
    expect(repeatFrom('2027-01-31')).toEqual({ dueDay: 31, nextDate: '2027-02-28' });
  });

  it('counts a payment as the bill when the bill is due within two weeks', () => {
    expect(paymentCoversBill(bill, '2026-12-16')).toBe(true);
    expect(paymentCoversBill(bill, '2026-12-01')).toBe(false);
    expect(paymentCoversBill({ ...bill, nextDate: '2026-12-10' }, '2026-12-16')).toBe(true);
  });
});

describe('debt detail', () => {
  it('lists the last 12 months since the debt was added, across the new year', () => {
    expect(balanceMonths('2026-10-05', '2026-12')).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(balanceMonths('2026-12-05', '2027-01')).toEqual(['2026-12', '2027-01']);
    expect(balanceMonths('2024-06-01', '2026-03')).toHaveLength(12);
    expect(balanceMonths('2024-06-01', '2026-03')[0]).toBe('2025-04');
    expect(balanceMonths('2027-01-01', '2026-12')).toEqual(['2027-01']);
  });

  it('counts paid-off from 12 months back or the day it was added', () => {
    expect(paidSinceDate('2026-10-05', '2026-12')).toBe('2026-10-05');
    expect(paidSinceDate('2026-12-05', '2027-01')).toBe('2026-12-05');
    expect(paidSinceDate('2024-06-01', '2026-12')).toBe('2026-01-01');
  });

  it('lists payments newest first', () => {
    const a = entry({ id: 'a', accountId: 'car', amountCents: 1, date: '2026-11-27' });
    const b = entry({ id: 'b', accountId: 'car', amountCents: 1, date: '2026-12-27' });
    const c = entry({
      id: 'c',
      accountId: 'car',
      amountCents: 1,
      date: '2026-12-27',
      createdAt: new Date(5),
    });
    const other = entry({ accountId: 'card', amountCents: 1 });
    const borrowed = entry({ accountId: 'car', type: 'new_debt', amountCents: 1 });
    expect(paymentsFor([a, b, c, other, borrowed], 'car').map((e) => e.id)).toEqual([
      'c',
      'b',
      'a',
    ]);
  });

  it('works out what-ifs', () => {
    expect(whatIfs(120000, undefined, 10000, '2026-12')).toEqual([
      { extraCents: 0, monthlyCents: 10000, month: '2027-12', monthsSooner: 0 },
      { extraCents: 10000, monthlyCents: 20000, month: '2027-06', monthsSooner: 6 },
      { extraCents: 20000, monthlyCents: 30000, month: '2027-04', monthsSooner: 8 },
    ]);
    expect(whatIfs(120000, undefined, 0, '2026-12')[0]).toEqual({
      extraCents: 0,
      monthlyCents: 0,
      month: null,
      monthsSooner: 0,
    });
  });
});

describe('Activity debt rows', () => {
  it('lists debts, biggest first, with a payoff month', () => {
    const entries = [
      entry({ accountId: 'car', amountCents: 40000, date: '2026-11-10', month: '2026-11' }),
      entry({ accountId: 'car', amountCents: 20000 }),
    ];
    expect(debtRows([fund, card, car], entries, [], '2026-12')).toEqual([
      // Nothing paid in October or November: no payoff date.
      { account: card, leftCents: 50000, debtFreeMonth: null, share: 0, paceCents: 0, real: true },
      // $600 of $1,000 paid. Really paid: $0 in October, $400 in November = $200 a month
      // (December isn't finished), so the $400 left goes in 2 months.
      {
        account: car,
        leftCents: 40000,
        debtFreeMonth: '2027-02',
        share: 0.6,
        paceCents: 20000,
        real: true,
      },
    ]);
    // A debt added this month has no finished month yet: its set payment ($100 minimum).
    const fresh = { ...car, openedOn: '2026-12-01' };
    expect(debtRows([fresh], [], [], '2026-12')[0]).toMatchObject({
      paceCents: 10000,
      real: false,
      debtFreeMonth: '2027-10',
    });
    const tie = { ...card, id: 'b', name: 'B', openingBalanceCents: 50000 };
    expect(debtRows([card, tie], [], [], '2026-12').map((r) => r.account.name)).toEqual([
      'B',
      'Visa',
    ]);
  });
});

describe('payment saved', () => {
  it('shows before and after for the debt and all debts', () => {
    const entries = [
      entry({ accountId: 'car', amountCents: 25000 }),
      entry({ accountId: 'card', amountCents: 5000 }),
    ];
    expect(paymentResult(car, [car, card, fund], entries, 25000)).toEqual({
      beforeCents: 100000,
      afterCents: 75000,
      totalBeforeCents: 145000,
      totalAfterCents: 120000,
      share: 0.25,
      milestone: { percent: 30, awayCents: 5000 },
    });
  });

  it('formats short dates', () => {
    expect(shortDate('2027-01-27')).toBe('Jan 27');
  });
});

describe('debt payments by debt', () => {
  it('adds up each debt’s payments in the month, biggest first', () => {
    const entries = [
      entry({ accountId: 'card', amountCents: 5000 }),
      entry({ accountId: 'car', amountCents: 25000 }),
      entry({ accountId: 'car', amountCents: 5000 }),
      entry({ accountId: 'car', amountCents: 9900, month: '2026-11', date: '2026-11-20' }),
      entry({ accountId: 'fund', amountCents: 7000, type: 'savings_deposit' }),
    ];
    expect(debtPaymentsIn([fund, card, car], entries, '2026-12')).toEqual([
      { account: car, cents: 30000 },
      { account: card, cents: 5000 },
    ]);
    expect(debtPaymentsIn([car, card], [], '2026-12')).toEqual([]);
    const tie = [
      entry({ accountId: 'car', amountCents: 100 }),
      entry({ accountId: 'card', amountCents: 100 }),
    ];
    expect(debtPaymentsIn([card, car], tie, '2026-12').map((p) => p.account.name)).toEqual([
      'Car loan',
      'Visa',
    ]);
  });
});
