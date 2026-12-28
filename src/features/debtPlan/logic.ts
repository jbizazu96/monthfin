import {
  addMonthsToKey,
  debtBalance,
  formatMoney,
  isDebtAccount,
  monthInText,
  monthsBetween,
  orderDebts,
  originalDebt,
  simulatePayoff,
  decimalMark,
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
import { t } from '@/lib/i18n';

// Debt payoff plan (design flow B): compare snowball and avalanche, follow the order, and
// celebrate each debt paid off. Pure functions; the screens only display what these return.

/** "Extra each month, on top of what you pay now". */
export const EXTRA_CHOICES: Cents[] = [0, 10000, 20000, 30000];

/** The two plans, in the app's language. */
export function strategies(): { id: DebtStrategy; name: string; rule: string; why: string }[] {
  return [
    {
      id: 'snowball',
      name: t('debtPlan.snowball'),
      rule: t('debtPlan.snowballRule'),
      why: t('debtPlan.snowballWhy'),
    },
    {
      id: 'avalanche',
      name: t('debtPlan.avalanche'),
      rule: t('debtPlan.avalancheRule'),
      why: t('debtPlan.avalancheWhy'),
    },
  ];
}

export function strategyInfo(id: DebtStrategy) {
  return id === 'avalanche' ? strategies()[1] : strategies()[0];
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
  /** Its balance at the end of each month ahead under the plan, down to 0 (`balancesById`). */
  ahead: Cents[];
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
    ahead: plan.balancesById[d.id],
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
const months = (n: number) => t('debtPlan.months', { count: n });

/** The line under the extra chips: what the extra money buys, against paying no extra. */
export function extraHeadline(
  extraCents: Cents,
  withExtra: StrategyResult | null,
  withoutExtra: StrategyResult | null,
): string {
  if (!withExtra) return t('debtPlan.stuck');
  if (extraCents === 0) return t('debtPlan.justNow');
  const label = t('debtPlan.plusAMonth', { amount: whole(extraCents) });
  if (!withoutExtra) {
    return t('debtPlan.makesItWork', {
      label,
      month: monthInText(withExtra.debtFreeMonth, 'MMM yyyy'),
    });
  }
  const sooner = monthsBetween(withExtra.debtFreeMonth, withoutExtra.debtFreeMonth);
  const saved = withoutExtra.interestCents - withExtra.interestCents;
  const parts: string[] = [];
  if (sooner > 0) parts.push(t('debtPlan.sooner', { months: months(sooner) }));
  if (saved > 0) parts.push(t('debtPlan.lessInterest', { amount: whole(saved) }));
  if (parts.length === 0) return t('debtPlan.sameFinish', { label });
  return t('debtPlan.labelParts', { label, parts: parts.join(', ') });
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
  if (sameOrder) return t('debtPlan.sameOrder');

  const parts: string[] = [];
  const finish = monthsBetween(snowball.debtFreeMonth, avalanche.debtFreeMonth);
  const saves = snowball.interestCents - avalanche.interestCents;
  const snowballName = t('debtPlan.snowball');
  const avalancheName = t('debtPlan.avalanche');
  if (finish === 0) parts.push(t('debtPlan.sameLine'));
  else if (finish > 0)
    parts.push(t('debtPlan.finishesSooner', { name: snowballName, months: months(finish) }));
  else parts.push(t('debtPlan.finishesSooner', { name: avalancheName, months: months(-finish) }));
  if (saves > 0) parts.push(t('debtPlan.saves', { name: avalancheName, amount: whole(saves) }));
  else if (saves < 0)
    parts.push(t('debtPlan.saves', { name: snowballName, amount: whole(-saves) }));
  const firstWin = monthsBetween(snowball.firstWinMonth, avalanche.firstWinMonth);
  if (firstWin > 0) {
    parts.push(t('debtPlan.firstWinSooner', { name: snowballName, months: months(firstWin) }));
  } else if (firstWin < 0) {
    parts.push(t('debtPlan.firstWinSooner', { name: avalancheName, months: months(-firstWin) }));
  }
  if (parts.length === 1) parts.push(t('debtPlan.pickOne'));
  return parts.join(' ');
}

/** One debt as the payoff plan sees it: the debt page follows this while a plan is shown. */
export interface DebtInPlan {
  /** 1 = the debt getting the extra money now. */
  place: number;
  payoffMonth: MonthKey;
  ahead: Cents[];
  /** What it gets each month now: its own payment, plus all the extra when it's first. */
  nowCents: Cents;
  /** The debt paid off just before it, whose money then rolls into it; null when it's first. */
  afterName: string | null;
}

/** Where a debt sits in the plan; null when it isn't in it (paid off, or not a debt). */
export function debtInPlan(
  result: StrategyResult,
  accountId: string,
  extraCents: Cents,
): DebtInPlan | null {
  const index = result.order.findIndex((d) => d.account.id === accountId);
  if (index < 0) return null;
  const debt = result.order[index];
  return {
    place: index + 1,
    payoffMonth: debt.payoffMonth,
    ahead: debt.ahead,
    nowCents: index === 0 ? focusPayment(result, extraCents) : debt.monthlyCents,
    afterName: index === 0 ? null : result.order[index - 1].account.name,
  };
}

/** One step of the plan: from one debt paid off to the next. */
export interface PlanStep {
  /** First month of the step; null for the first step ("Now"). */
  from: MonthKey | null;
  /** Last month of the step: when a debt is paid off. */
  to: MonthKey;
  months: number;
  /** The debt getting the extra money, and what it gets each month in this step. */
  focus: { name: string; cents: Cents };
  /** The other debts still owed: their own payments (debts paid $0 a month are left out). */
  others: { name: string; cents: Cents }[];
  /** Debts paid off at the end of this step. */
  paidOff: string[];
}

/**
 * The plan as steps to follow: the same money every month (each debt's payment plus the extra),
 * all of what's not needed for the other debts' own payments going to the first debt in line.
 * A new step starts each time a debt is paid off and its money moves on. Built from the
 * payoff months `runStrategy` worked out, so the steps match the order list.
 */
export function planSteps(
  result: StrategyResult,
  extraCents: Cents,
  currentMonth: MonthKey,
): PlanStep[] {
  const total = result.order.reduce((sum, d) => sum + d.monthlyCents, 0) + extraCents;
  const ends = [...new Set(result.order.map((d) => d.payoffMonth))].sort();
  let from: MonthKey | null = null;
  let done = 0;
  return ends.map((to) => {
    // Still owed during this step: the debts paid off at its end or later, in plan order.
    const [focus, ...others] = result.order.filter((d) => d.payoffMonth >= to);
    const othersCents = others.reduce((sum, d) => sum + d.monthlyCents, 0);
    const reached = monthsBetween(currentMonth, to);
    const step: PlanStep = {
      from,
      to,
      months: reached - done,
      focus: { name: focus.account.name, cents: total - othersCents },
      others: others
        .filter((d) => d.monthlyCents > 0)
        .map((d) => ({ name: d.account.name, cents: d.monthlyCents })),
      paidOff: result.order.filter((d) => d.payoffMonth === to).map((d) => d.account.name),
    };
    done = reached;
    from = addMonthsToKey(to, 1);
    return step;
  });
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
  const win = t('debtPlan.paidOffIn', {
    name: first.account.name,
    month: monthInText(first.payoffMonth, when),
  });
  let then = t('debtPlan.lastOne');
  if (first !== focus) {
    // A debt finishes on its own payments first; that payment joins the focus debt.
    then = t('debtPlan.rollsInto', { amount: whole(first.monthlyCents), name: focus.account.name });
  } else if (second) {
    then = t('debtPlan.rollsInto', {
      amount: whole(focusPayment(result, extraCents)),
      name: second.account.name,
    });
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

const word = (n: number) => t('debtPlan.numberWords').split(',')[n] ?? String(n);

/** "One down, four to go." */
export function downToGo(paid: number, left: number): string {
  if (left === 0) return t('debtPlan.allGone');
  return t('debtPlan.downToGo', { paid: word(paid), left: word(left).toLowerCase() });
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
    detail: t('debtPlan.planDetail', {
      name: strategyInfo(plan.strategy).name,
      month: monthInText(result.debtFreeMonth, 'MMM yyyy'),
    }),
  };
}

/**
 * Questions for the floating "Ask Coach" button on the Debt payoff pages. A plan being
 * previewed isn't in Coach's summary yet, so each question carries what's on screen: the
 * strategy, the extra amount, the debt-free month and the debt first in line.
 */
export function payoffQuestions(
  page:
    | { kind: 'compare'; extraCents: Cents | null }
    | {
        kind: 'order';
        strategy: DebtStrategy;
        extraCents: Cents;
        debtFreeMonth: MonthKey;
        focusName: string;
      }
    | { kind: 'gone'; name: string; freedCents: Cents; debtsLeft: number }
    | {
        kind: 'debt';
        name: string;
        balanceCents: Cents;
        ratePercent: number | null;
        monthlyCents: Cents;
        payoffMonth: MonthKey | null;
        planName: string | null;
        /** Its pay-off goal when the pace misses it: the goal month and what it needs a month. */
        goal?: { month: MonthKey; neededCents: Cents } | null;
      },
): string[] {
  if (page.kind === 'debt') {
    const balance = whole(page.balanceCents);
    const owe =
      page.ratePercent !== null && page.ratePercent > 0
        ? t('debtPlan.qOweRate', {
            debt: page.name,
            balance,
            rate: String(page.ratePercent).replace('.', decimalMark()),
          })
        : t('debtPlan.qOwe', { debt: page.name, balance });
    const first = page.goal
      ? t('debtPlan.qDebtGoal', {
          owe,
          goal: monthInText(page.goal.month, 'MMMM yyyy'),
          amount: whole(page.goal.neededCents),
        })
      : null;
    return [
      first ??
        (page.payoffMonth
          ? t('debtPlan.qDebtSooner', { owe, month: monthInText(page.payoffMonth, 'MMMM yyyy') })
          : t('debtPlan.qDebtStuck', { owe })),
      page.monthlyCents > 0
        ? t('debtPlan.qDebtMore', { debt: page.name, amount: whole(page.monthlyCents) })
        : t('debtPlan.qDebtHowMuch', { debt: page.name }),
      page.planName
        ? t('debtPlan.qDebtInPlan', { debt: page.name, name: page.planName })
        : t('debtPlan.qDebtFirst', { debt: page.name }),
      t('debtPlan.qDebtLower', { debt: page.name }),
      t('debtPlan.qDebtMiss', { debt: page.name }),
    ];
  }
  if (page.kind === 'compare') {
    return [
      t('debtPlan.qWhich'),
      page.extraCents === null || page.extraCents === 0
        ? t('debtPlan.qHowMuchExtra')
        : t('debtPlan.qExtra', { amount: whole(page.extraCents) }),
      t('debtPlan.qFirst'),
      t('debtPlan.qFindExtra'),
      t('debtPlan.qCombine'),
    ];
  }
  if (page.kind === 'order') {
    const name = strategyInfo(page.strategy).name;
    const month = monthInText(page.debtFreeMonth, 'MMMM yyyy');
    return [
      page.extraCents > 0
        ? t('debtPlan.qSoonerExtra', { name, amount: whole(page.extraCents), month })
        : t('debtPlan.qSooner', { name, month }),
      t('debtPlan.qWhyFirst', { debt: page.focusName, name }),
      t('debtPlan.qStayOnTrack', { name }),
      t('debtPlan.qMotivated'),
      t('debtPlan.qMissPlan'),
    ];
  }
  if (page.debtsLeft === 0) {
    return [
      t('debtPlan.qAfterFree'),
      t('debtPlan.qStayFree'),
      t('debtPlan.qSaveNext'),
      t('debtPlan.qCelebrate'),
      t('debtPlan.qInvest'),
    ];
  }
  return [
    page.freedCents > 0
      ? t('debtPlan.qFreed', { debt: page.name, amount: whole(page.freedCents) })
      : t('debtPlan.qNextDebt', { debt: page.name }),
    t('debtPlan.qHowLong'),
    t('debtPlan.qSaveOrPay'),
    t('debtPlan.qCelebrate'),
    t('debtPlan.qMotivated'),
  ];
}

/** What a plan card is better at, as a small tag: less interest, a quicker first win, sooner out. */
export type PlanTag = 'lessInterest' | 'firstWin' | 'sooner';

/**
 * The tags on the compare page's Snowball and Avalanche cards: each gets the ones it wins
 * (nothing for a tie, or when the plans come out the same or one can't finish).
 */
export function planTags(
  snowball: StrategyResult | null,
  avalanche: StrategyResult | null,
): Record<DebtStrategy, PlanTag[]> {
  const tags: Record<DebtStrategy, PlanTag[]> = { snowball: [], avalanche: [] };
  if (!snowball || !avalanche) return tags;
  const finish = monthsBetween(snowball.debtFreeMonth, avalanche.debtFreeMonth);
  if (finish > 0) tags.snowball.push('sooner');
  if (finish < 0) tags.avalanche.push('sooner');
  // At least a dollar apart, so rounding never makes a winner.
  const saves = snowball.interestCents - avalanche.interestCents;
  if (saves >= 100) tags.avalanche.push('lessInterest');
  if (saves <= -100) tags.snowball.push('lessInterest');
  const firstWin = monthsBetween(snowball.firstWinMonth, avalanche.firstWinMonth);
  if (firstWin > 0) tags.snowball.push('firstWin');
  if (firstWin < 0) tags.avalanche.push('firstWin');
  return tags;
}
