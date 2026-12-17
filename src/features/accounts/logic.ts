import { savingsBalance, type BalanceEntry } from '@/lib/money';
import type { Account, Cents, Goal } from '@/types';

/** One savings account on Debts and savings: its balance and the goal it belongs to. */
export interface SavingsRow {
  account: Account;
  balanceCents: Cents;
  goal: Goal | null;
}

/** Savings accounts, biggest balance first. */
export function savingsRows(
  accounts: Account[],
  entries: BalanceEntry[],
  goals: Goal[],
): SavingsRow[] {
  return accounts
    .filter((account) => account.type === 'savings')
    .map((account) => ({
      account,
      balanceCents: savingsBalance(account, entries),
      goal: goals.find((goal) => goal.accountId === account.id) ?? null,
    }))
    .sort(
      (a, b) => b.balanceCents - a.balanceCents || a.account.name.localeCompare(b.account.name),
    );
}
