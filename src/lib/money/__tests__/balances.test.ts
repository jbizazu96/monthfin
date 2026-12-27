import type { Account } from '@/types';

import {
  type BalanceEntry,
  debtBalance,
  inStartingAmount,
  isDebtAccount,
  savingsBalance,
  totalDebt,
  totalSavings,
} from '../balances';

const car: Account = {
  id: 'car',
  name: 'Car loan',
  type: 'debt',
  openingBalanceCents: 1625414,
  openedOn: '2026-01-01',
};
const card: Account = {
  id: 'inb',
  name: 'INB CC',
  type: 'credit_card',
  openingBalanceCents: 372465,
  openedOn: '2026-01-01',
};
const emergency: Account = {
  id: 'em',
  name: 'Emergency',
  type: 'savings',
  openingBalanceCents: 20000,
  openedOn: '2026-01-01',
};

const entries: BalanceEntry[] = [
  { type: 'debt_payment', amountCents: 35000, accountId: 'car' },
  { type: 'debt_payment', amountCents: 35000, accountId: 'car' },
  { type: 'new_debt', amountCents: 10000, accountId: 'inb' },
  { type: 'adjustment', amountCents: -1500, accountId: 'inb' },
  { type: 'savings_deposit', amountCents: 20000, accountId: 'em' },
  { type: 'savings_withdrawal', amountCents: 5000, accountId: 'em' },
  { type: 'adjustment', amountCents: 100, accountId: 'em' },
  { type: 'expense', amountCents: 9999, accountId: 'car' }, // not a balance change
  { type: 'income', amountCents: 9999, accountId: 'em' }, // not a balance change
];

describe('debtBalance', () => {
  it('subtracts payments from the opening balance', () => {
    expect(debtBalance(car, entries)).toBe(1625414 - 70000);
  });

  it('adds new debt and applies signed adjustments', () => {
    expect(debtBalance(card, entries)).toBe(372465 + 10000 - 1500);
  });
});

describe('savingsBalance', () => {
  it('adds deposits, subtracts withdrawals, applies adjustments', () => {
    expect(savingsBalance(emergency, entries)).toBe(20000 + 20000 - 5000 + 100);
  });
});

describe('totals', () => {
  const accounts = [car, card, emergency];

  it('sums debt over loans and credit cards only', () => {
    expect(totalDebt(accounts, entries)).toBe(1625414 - 70000 + 372465 + 8500);
  });

  it('sums savings accounts only', () => {
    expect(totalSavings(accounts, entries)).toBe(35100);
  });

  it('knows which accounts are debts', () => {
    expect(isDebtAccount(car)).toBe(true);
    expect(isDebtAccount(card)).toBe(true);
    expect(isDebtAccount(emergency)).toBe(false);
  });
});

describe('the starting amount already holds earlier entries', () => {
  const goal = { id: 'goal', openingBalanceCents: 200000, openedOn: '2026-12-10' };

  it('leaves out entries dated before the account was added', () => {
    const entries: BalanceEntry[] = [
      { type: 'savings_deposit', amountCents: 50000, accountId: 'goal', date: '2026-11-15' },
      { type: 'savings_deposit', amountCents: 30000, accountId: 'goal', date: '2026-12-10' },
      { type: 'debt_payment', amountCents: 35000, accountId: 'goal', date: '2026-11-27' },
    ];
    expect(savingsBalance(goal, entries)).toBe(230000);
    expect(debtBalance(goal, entries)).toBe(200000);
  });

  it('counts entries without a date, and every entry of an account without one', () => {
    expect(inStartingAmount(goal, {})).toBe(false);
    expect(inStartingAmount({}, { date: '2020-01-01' })).toBe(false);
    expect(inStartingAmount(goal, { date: '2026-12-09' })).toBe(true);
  });
});
