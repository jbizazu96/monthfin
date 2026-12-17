import {
  addMonthsToKey,
  debtBalance,
  formatMoney,
  formatMonth,
  isDebtAccount,
  monthsBetween,
  orderDebts,
  originalDebt,
  simulatePayoff,
} from '@/lib/money';
import type {
  Account,
  Cents,
  DateKey,
  DebtStrategy,
  Entry,
  MonthKey,
  RecurringItem,
} from '@/types';

import { monthlyPayment } from '@/features/debts/logic';

// Debt payoff plan (design flow B): compare snowball and avalanche, follow the order, and
// celebrate each debt paid off. Pure functions; the screens only display what these return.

/** "Extra each month, on top of what you pay now". */
export const EXTRA_CHOICES: Cents[] = [0, 10000, 20000, 30000];

export const STRATEGIES: { id: DebtStrategy; name: string; rule: string; why: string }[] = [
  {
    id: 'snowball',
    name: 'Snowball',
    rule: 'Smallest balance first',
    why: 'Quick wins keep you going.',
  },
  {
    id: 'avalanche',
    name: 'Avalanche',
    rule: 'Highest interest first',
    why: 'Least interest, slower first win.',
  },
];

export function strategyInfo(id: DebtStrategy) {
  return id === 'avalanche' ? STRATEGIES[1] : STRATEGIES[0];
}

/** A debt still being paid, with what the household pays on it each month. */
export interface PlanDebt {
  account: Account;
  balanceCents: Cents;
  /** What they pay each month: the repeating payment, else the minimum. */
  monthlyCents: Cents;
}

/** Debts with money still owed, biggest first (for a stable look before ordering). */
export function planDebts(
  accounts: Account[],
  entries: Entry[],
  recurring: RecurringItem[],
): PlanDebt[] {
  return accounts
    .filter(isDebtAccount)
    .map((account) => ({
      account,
      balanceCents: Math.max(0, debtBalance(account, entries)),
      monthlyCents: monthlyPayment(account, recurring),
    }))
    .filter((d) => d.balanceCents > 0)
    .sort((a, b) => b.balanceCents - a.balanceCents);
}

/**
 * The rollover: monthly payments of debts paid off since the plan started. That money keeps
 * going to debts (the next one in line) instead of disappearing.
 */
export function rolloverCents(
  accounts: Account[],
  entries: Entry[],
  recurring: RecurringItem[],
  startedOn: DateKey,
): Cents {
  return accounts
    .filter(isDebtAccount)
    .filter((account) => debtBalance(account, entries) <= 0)
    .filter((account) =>
      entries.some(
        (e) => e.accountId === account.id && e.type === 'debt_payment' && e.date >= startedOn,
      ),
    )
    .reduce((sum, account) => sum + monthlyPayment(account, recurring), 0);
}

export interface OrderedDebt extends PlanDebt {
  payoffMonth: MonthKey;
}

export interface StrategyResult {
  strategy: DebtStrategy;
  /** Debts in the order the extra money goes to them. */
  order: OrderedDebt[];
  debtFreeMonth: MonthKey;
  interestCents: Cents;
  /** When the first debt is gone. */
  firstWinMonth: MonthKey;
}

/**
 * Run one strategy from next month on. `extraCents` is on top of every debt's own monthly
 * payment (include the rollover). null when the payments never get ahead of the interest.
 */
export function runStrategy(
  debts: PlanDebt[],
  strategy: DebtStrategy,
  extraCents: Cents,
  currentMonth: MonthKey,
): StrategyResult | null {
  if (debts.length === 0) return null;
  const input = debts.map((d) => ({
    id: d.account.id,
    balanceCents: d.balanceCents,
    apr: d.account.interestRate,
    minPaymentCents: d.monthlyCents,
    debt: d,
  }));
  const plan = simulatePayoff(input, extraCents, strategy);
  if (!plan) return null;
  const order = orderDebts(input, strategy).map((d) => ({
    ...d.debt,
    payoffMonth: addMonthsToKey(currentMonth, plan.payoffMonthById[d.id]),
  }));
  const first = Math.min(...Object.values(plan.payoffMonthById));
  return {
    strategy,
    order,
    debtFreeMonth: addMonthsToKey(currentMonth, plan.months),
    interestCents: plan.totalInterestCents,
    firstWinMonth: addMonthsToKey(currentMonth, first),
  };
}

const whole = (cents: Cents) => formatMoney(cents, { whole: true });
const months = (n: number) => (n === 1 ? '1 month' : `${n} months`);

/** The line under the extra chips: what the extra money buys, against paying no extra. */
export function extraHeadline(
  extraCents: Cents,
  withExtra: StrategyResult | null,
  withoutExtra: StrategyResult | null,
): string {
  if (!withExtra) return 'These payments don’t get ahead of the interest yet. Try a bit more.';
  if (extraCents === 0) return 'Just what you pay now. A little extra each month finishes sooner.';
  const label = `+${whole(extraCents)} a month`;
  if (!withoutExtra) {
    return `${label} makes it work: debt-free by ${formatMonth(withExtra.debtFreeMonth, 'MMM yyyy')}.`;
  }
  const sooner = monthsBetween(withExtra.debtFreeMonth, withoutExtra.debtFreeMonth);
  const saved = withoutExtra.interestCents - withExtra.interestCents;
  const parts: string[] = [];
  if (sooner > 0) parts.push(`${months(sooner)} sooner`);
  if (saved > 0) parts.push(`${whole(saved)} less interest`);
  if (parts.length === 0) return `${label}: about the same finish line.`;
  return `${label}: ${parts.join(', ')}.`;
}

/** The honest summary under the two plan cards. */
export function compareNote(
  snowball: StrategyResult | null,
  avalanche: StrategyResult | null,
): string | null {
  if (!snowball || !avalanche) return null;
  const sameOrder =
    snowball.order.map((d) => d.account.id).join() ===
    avalanche.order.map((d) => d.account.id).join();
  if (sameOrder) return 'With these debts both plans go in the same order, so they end the same.';

  const parts: string[] = [];
  const finish = monthsBetween(snowball.debtFreeMonth, avalanche.debtFreeMonth);
  const saves = snowball.interestCents - avalanche.interestCents;
  if (finish === 0) parts.push('Same finish line.');
  else if (finish > 0) parts.push(`Snowball finishes ${months(finish)} sooner.`);
  else parts.push(`Avalanche finishes ${months(-finish)} sooner.`);
  if (saves > 0) parts.push(`Avalanche saves ${whole(saves)}.`);
  else if (saves < 0) parts.push(`Snowball saves ${whole(-saves)}.`);
  const firstWin = monthsBetween(snowball.firstWinMonth, avalanche.firstWinMonth);
  if (firstWin > 0) parts.push(`Snowball gets your first win ${months(firstWin)} sooner.`);
  else if (firstWin < 0) parts.push(`Avalanche gets your first win ${months(-firstWin)} sooner.`);
  if (parts.length === 1) parts.push('Pick the one that feels right.');
  return parts.join(' ');
}

/** What the debt to focus on gets each month: its own payment plus all the extra. */
export function focusPayment(result: StrategyResult, extraCents: Cents): Cents {
  return result.order[0].monthlyCents + extraCents;
}

/** "Next win: Percy paid off in February. Then $300 rolls into the Amazon card." */
export function nextWinText(
  result: StrategyResult,
  extraCents: Cents,
  currentMonth: MonthKey,
): { win: string; then: string } {
  const [focus, second] = result.order;
  const first = firstWin(result);
  const when = monthsBetween(currentMonth, first.payoffMonth) <= 12 ? 'MMMM' : 'MMMM yyyy';
  const win = `${first.account.name} paid off in ${formatMonth(first.payoffMonth, when)}`;
  let then = 'That’s the last one.';
  if (first !== focus) {
    // A debt finishes on its own payments first; that payment joins the focus debt.
    then = `Then its ${whole(first.monthlyCents)} a month rolls into ${focus.account.name}.`;
  } else if (second) {
    then = `Then its ${whole(focusPayment(result, extraCents))} a month rolls into ${second.account.name}.`;
  }
  return { win, then };
}

/**
 * The next win: the debt paid off first. Usually the one getting the extra money, but a small
 * debt can finish sooner on its own payments (avalanche). Ties go to the earlier in the order.
 */
export function firstWin(result: StrategyResult): OrderedDebt {
  return result.order.reduce((best, d) => (d.payoffMonth < best.payoffMonth ? d : best));
}

/** Months from now until `month` (at least 0), for the "2 mo" countdown on Home. */
export function monthsAway(currentMonth: MonthKey, month: MonthKey): number {
  return Math.max(0, monthsBetween(currentMonth, month));
}

/** One bar segment per debt: sized by what it started at, filled by how much is paid. */
export interface Segment {
  id: string;
  weight: number;
  filled: number;
}

export function debtSegments(accounts: Account[], entries: Entry[], ids?: string[]): Segment[] {
  const debts = accounts.filter(isDebtAccount);
  const picked = ids ? ids.map((id) => debts.find((d) => d.id === id)).filter(isAccount) : debts;
  return picked
    .map((account) => {
      const original = originalDebt(account, entries);
      const left = Math.max(0, debtBalance(account, entries));
      return {
        id: account.id,
        weight: Math.max(original, left),
        filled: original > 0 ? Math.min(1, Math.max(0, 1 - left / original)) : 1,
      };
    })
    .filter((s) => s.weight > 0);
}

const isAccount = (a: Account | undefined): a is Account => a !== undefined;

const WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const word = (n: number) => WORDS[n] ?? String(n);

/** "One down, four to go." */
export function downToGo(paid: number, left: number): string {
  if (left === 0) return 'That was the last one. You’re debt-free!';
  return `${word(paid)} down, ${word(left).toLowerCase()} to go.`;
}

/** What the "A debt is gone" screen shows (B3). */
export interface DebtGone {
  total: number;
  left: number;
  /** Debt-free month with the plan (or with what they pay now when there is no plan). */
  debtFreeMonth: MonthKey | null;
  /** The monthly payment that is free now. */
  freedCents: Cents;
  next: { name: string; monthlyCents: Cents; winMonth: MonthKey } | null;
  segments: Segment[];
}

export function debtGone(input: {
  account: Account;
  accounts: Account[];
  entries: Entry[];
  recurring: RecurringItem[];
  plan: { strategy: DebtStrategy; extraCents: Cents; startedOn: DateKey } | null;
  currentMonth: MonthKey;
}): DebtGone {
  const { account, accounts, entries, recurring, plan, currentMonth } = input;
  const segments = debtSegments(accounts, entries);
  const debts = planDebts(accounts, entries, recurring);
  const extra = plan
    ? plan.extraCents + rolloverCents(accounts, entries, recurring, plan.startedOn)
    : 0;
  const result = runStrategy(debts, plan?.strategy ?? 'snowball', extra, currentMonth);
  const focus = result?.order[0];
  return {
    total: segments.length,
    left: debts.length,
    debtFreeMonth: result?.debtFreeMonth ?? null,
    freedCents: monthlyPayment(account, recurring),
    next:
      plan && result && focus
        ? {
            name: focus.account.name,
            monthlyCents: focusPayment(result, extra),
            winMonth: firstWin(result).payoffMonth,
          }
        : null,
    segments,
  };
}

/** Home's "Next win" card: the debt paid off first and the months until it is gone. */
export interface NextWin {
  name: string;
  monthsAway: number;
  /** "Snowball plan · debt-free Oct 2029" */
  detail: string;
}

export function nextWin(
  plan: { strategy: DebtStrategy; extraCents: Cents; startedOn: DateKey },
  accounts: Account[],
  entries: Entry[],
  recurring: RecurringItem[],
  currentMonth: MonthKey,
): NextWin | null {
  const debts = planDebts(accounts, entries, recurring);
  const extra = plan.extraCents + rolloverCents(accounts, entries, recurring, plan.startedOn);
  const result = runStrategy(debts, plan.strategy, extra, currentMonth);
  if (!result) return null;
  const win = firstWin(result);
  return {
    name: win.account.name,
    monthsAway: monthsAway(currentMonth, win.payoffMonth),
    detail: `${strategyInfo(plan.strategy).name} plan · debt-free ${formatMonth(result.debtFreeMonth, 'MMM yyyy')}`,
  };
}
