import { useAccounts, useBalanceEntries, useDebtPlan, useRecurring } from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import { monthOfDateKey } from '@/lib/money';
import type { Account, Cents, DateKey, DebtPlan, Entry, MonthKey, RecurringItem } from '@/types';

import { planDebts, rolloverCents, type PlanDebt } from './logic';

export interface DebtPlanData {
  today: DateKey;
  currentMonth: MonthKey;
  accounts: Account[];
  entries: Entry[];
  recurring: RecurringItem[];
  /** Debts with money still owed. */
  debts: PlanDebt[];
  /** The saved plan; null when none was picked yet. */
  plan: DebtPlan | null;
  /** Payments of debts paid off since the plan started; they keep going to debts. */
  rolloverCents: Cents;
  /** What they pay on debts each month now (their payments plus the rollover). */
  payingCents: Cents;
}

/** Everything the payoff plan screens need; undefined while loading. */
export function useDebtPlanData(hid: string): DebtPlanData | undefined {
  const today = useToday();
  const accounts = useAccounts(hid);
  const entries = useBalanceEntries(hid);
  const recurring = useRecurring(hid);
  const plan = useDebtPlan(hid);
  if (!accounts || !entries || !recurring || plan === undefined) return undefined;

  const debts = planDebts(accounts, entries, recurring);
  const rollover = plan ? rolloverCents(accounts, entries, recurring, plan.startedOn) : 0;
  return {
    today,
    currentMonth: monthOfDateKey(today),
    accounts,
    entries,
    recurring,
    debts,
    plan,
    rolloverCents: rollover,
    payingCents: debts.reduce((sum, d) => sum + d.monthlyCents, 0) + rollover,
  };
}
