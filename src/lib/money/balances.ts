import type { Account, Cents, Entry } from '@/types';

export type BalanceEntry = Pick<Entry, 'type' | 'amountCents' | 'accountId'> &
  Partial<Pick<Entry, 'date'>>;

/** An account as balances read it; `openedOn` is the day its starting amount was typed. */
export type BalanceAccount = Pick<Account, 'id' | 'openingBalanceCents'> &
  Partial<Pick<Account, 'openedOn'>>;

/**
 * Whether an entry was already part of the account's starting amount (Josue's rule): a debt or
 * savings goal added in December with $2,000 already includes a deposit dated in November, so
 * that deposit counts in November's budget but never changes the balance.
 */
export function inStartingAmount(
  account: Partial<Pick<Account, 'openedOn'>>,
  entry: Partial<Pick<Entry, 'date'>>,
): boolean {
  return !!account.openedOn && !!entry.date && entry.date < account.openedOn;
}

function entriesFor(
  account: Pick<Account, 'id'> & Partial<Pick<Account, 'openedOn'>>,
  entries: BalanceEntry[],
): BalanceEntry[] {
  return entries.filter(
    (entry) => entry.accountId === account.id && !inStartingAmount(account, entry),
  );
}

/**
 * Debt left on a loan or credit card:
 * opening + new debt - payments ± adjustments (an adjustment's amount carries its own sign).
 */
export function debtBalance(account: BalanceAccount, entries: BalanceEntry[]): Cents {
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
export function savingsBalance(account: BalanceAccount, entries: BalanceEntry[]): Cents {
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
