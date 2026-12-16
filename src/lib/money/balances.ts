import type { Account, Cents, Entry } from '@/types';

export type BalanceEntry = Pick<Entry, 'type' | 'amountCents' | 'accountId'>;

function entriesFor(account: Pick<Account, 'id'>, entries: BalanceEntry[]): BalanceEntry[] {
  return entries.filter((entry) => entry.accountId === account.id);
}

/**
 * Debt left on a loan or credit card:
 * opening + new debt - payments ± adjustments (an adjustment's amount carries its own sign).
 */
export function debtBalance(
  account: Pick<Account, 'id' | 'openingBalanceCents'>,
  entries: BalanceEntry[],
): Cents {
  return entriesFor(account, entries).reduce((balance, entry) => {
    switch (entry.type) {
      case 'new_debt':
        return balance + entry.amountCents;
      case 'debt_payment':
        return balance - entry.amountCents;
      case 'adjustment':
        return balance + entry.amountCents;
      default:
        return balance;
    }
  }, account.openingBalanceCents);
}

/** Savings: opening + deposits - withdrawals ± adjustments. */
export function savingsBalance(
  account: Pick<Account, 'id' | 'openingBalanceCents'>,
  entries: BalanceEntry[],
): Cents {
  return entriesFor(account, entries).reduce((balance, entry) => {
    switch (entry.type) {
      case 'savings_deposit':
        return balance + entry.amountCents;
      case 'savings_withdrawal':
        return balance - entry.amountCents;
      case 'adjustment':
        return balance + entry.amountCents;
      default:
        return balance;
    }
  }, account.openingBalanceCents);
}

export function isDebtAccount(account: Pick<Account, 'type'>): boolean {
  return account.type === 'debt' || account.type === 'credit_card';
}

/** Sum of debt left across loans and credit cards. */
export function totalDebt(
  accounts: Pick<Account, 'id' | 'type' | 'openingBalanceCents'>[],
  entries: BalanceEntry[],
): Cents {
  return accounts
    .filter(isDebtAccount)
    .reduce((sum, account) => sum + debtBalance(account, entries), 0);
}

export function totalSavings(
  accounts: Pick<Account, 'id' | 'type' | 'openingBalanceCents'>[],
  entries: BalanceEntry[],
): Cents {
  return accounts
    .filter((account) => account.type === 'savings')
    .reduce((sum, account) => sum + savingsBalance(account, entries), 0);
}
