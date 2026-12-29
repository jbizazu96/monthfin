import type { Cents, Entry, MonthKey, MonthSummary } from '@/types';

/** The fields of an entry that affect the month summary. */
export type SummaryEntry = Pick<Entry, 'type' | 'amountCents' | 'month' | 'categoryId'>;

/** Numbers to add to a month doc (with FieldValue.increment). byCategory keys are category ids. */
export interface MonthDelta {
  incomeCents: Cents;
  spentCents: Cents;
  savedCents: Cents;
  debtPaidCents: Cents;
  newDebtCents: Cents;
  carriedCents: Cents;
  byCategory: Record<string, Cents>;
  entryCount: number;
}

export function emptyMonthDelta(): MonthDelta {
  return {
    incomeCents: 0,
    spentCents: 0,
    savedCents: 0,
    debtPaidCents: 0,
    newDebtCents: 0,
    carriedCents: 0,
    byCategory: {},
    entryCount: 0,
  };
}

export function emptySummary(): MonthSummary {
  return emptyMonthDelta();
}

/**
 * How one entry changes its month's summary. `sign` is +1 to add the entry, -1 to remove it.
 * Rules (CLAUDE.md): savings deposits are not spending; new debt is not income;
 * adjustments only change account balances, not the month's cash.
 */
export function entryDelta(entry: SummaryEntry, sign: 1 | -1 = 1): MonthDelta {
  const delta = emptyMonthDelta();
  const amount = entry.amountCents * sign;
  delta.entryCount = sign;
  switch (entry.type) {
    case 'income':
      delta.incomeCents = amount;
      break;
    case 'expense':
      delta.spentCents = amount;
      break;
    case 'debt_payment':
      delta.debtPaidCents = amount;
      break;
    case 'savings_deposit':
      delta.savedCents = amount;
      break;
    case 'savings_withdrawal':
      delta.savedCents = -amount;
      break;
    case 'new_debt':
      delta.newDebtCents = amount;
      break;
    case 'carry_over':
      delta.carriedCents = amount;
      break;
    case 'adjustment':
      break;
  }
  if (entry.categoryId && (entry.type === 'expense' || entry.type === 'income')) {
    delta.byCategory[entry.categoryId] = amount;
  }
  return delta;
}

export function addDeltas(a: MonthDelta, b: MonthDelta): MonthDelta {
  const byCategory: Record<string, Cents> = { ...a.byCategory };
  for (const [id, cents] of Object.entries(b.byCategory)) {
    byCategory[id] = (byCategory[id] ?? 0) + cents;
  }
  return {
    incomeCents: a.incomeCents + b.incomeCents,
    spentCents: a.spentCents + b.spentCents,
    savedCents: a.savedCents + b.savedCents,
    debtPaidCents: a.debtPaidCents + b.debtPaidCents,
    newDebtCents: a.newDebtCents + b.newDebtCents,
    carriedCents: a.carriedCents + b.carriedCents,
    byCategory,
    entryCount: a.entryCount + b.entryCount,
  };
}

/**
 * The month docs to update for a create (before = null), edit, or delete (after = null).
 * An edit subtracts the old entry and adds the new one; if the month changed, both months appear.
 */
export function monthDeltasForChange(
  before: SummaryEntry | null,
  after: SummaryEntry | null,
): Record<MonthKey, MonthDelta> {
  const result: Record<MonthKey, MonthDelta> = {};
  const apply = (entry: SummaryEntry, sign: 1 | -1) => {
    result[entry.month] = addDeltas(
      result[entry.month] ?? emptyMonthDelta(),
      entryDelta(entry, sign),
    );
  };
  if (before) apply(before, -1);
  if (after) apply(after, 1);
  return result;
}

/** Build a month summary from scratch (used by tests and to repair a month doc). */
export function summarizeEntries(entries: SummaryEntry[]): MonthSummary {
  return entries.reduce<MonthDelta>(
    (sum, entry) => addDeltas(sum, entryDelta(entry)),
    emptyMonthDelta(),
  );
}

export function income(summary: MonthSummary): Cents {
  return summary.incomeCents;
}

/** Cash out: expenses plus debt payments. */
export function spending(summary: MonthSummary): Cents {
  return summary.spentCents + summary.debtPaidCents;
}

/**
 * The month's own result: income - spending - savings deposits + savings withdrawals
 * (savedCents is already net). Money carried over from the month before isn't in it, so
 * trends, the year in review and best-month wins never count the same dollars twice.
 */
export function moneyLeft(summary: MonthSummary): Cents {
  return summary.incomeCents - spending(summary) - summary.savedCents;
}

/** Money carried over into this month from the one before (never income). */
export function carried(summary: MonthSummary): Cents {
  return summary.carriedCents ?? 0;
}

/**
 * What the person still has this month: the month's own money left plus what was carried
 * over into it. Home, Activity's month card and Calendar show this one.
 */
export function moneyAvailable(summary: MonthSummary): Cents {
  return moneyLeft(summary) + carried(summary);
}

/** (income - spending) / income, or null when there is no income yet. */
export function savingsRate(summary: MonthSummary): number | null {
  if (summary.incomeCents <= 0) return null;
  return (summary.incomeCents - spending(summary)) / summary.incomeCents;
}
