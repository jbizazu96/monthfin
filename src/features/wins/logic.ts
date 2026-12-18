import {
  addMonthsToKey,
  debtBalance,
  formatMonth,
  isDebtAccount,
  moneyLeft,
  type BalanceEntry,
} from '@/lib/money';
import { STREAK_MILESTONES } from '@/lib/streak';
import type { Account, Budget, Goal, MonthKey, MonthSummary } from '@/types';

import { planForMonth } from '@/features/activity/logic';
import { goalProgress } from '@/features/home/logic';

export type WinIcon = 'flame' | 'calendar' | 'card' | 'trophy' | 'piggy' | 'star';

/** One badge. Streak ones are personal; the rest come from the household's shared data. */
export interface Win {
  id: string;
  title: string;
  body: string;
  icon: WinIcon;
}

export interface WinsInput {
  /** This person's best logging streak. */
  bestStreak: number;
  /** Months the household checked in. */
  checkins: MonthKey[];
  accounts: Account[];
  entries: BalanceEntry[];
  goals: Goal[];
  months: Record<MonthKey, MonthSummary>;
  budgets: Budget[];
  /** This month: only months before it count for "best month" and "under plan". */
  currentMonth: MonthKey;
}

const CHECKIN_RUNS = [3, 6, 12];
const GOAL_STEPS = [0.25, 0.5, 0.75];

/** The longest run of months in a row in the list. */
export function longestRun(months: MonthKey[]): number {
  const set = new Set(months);
  let best = 0;
  for (const month of set) {
    if (set.has(addMonthsToKey(month, -1))) continue;
    let run = 1;
    while (set.has(addMonthsToKey(month, run))) run++;
    best = Math.max(best, run);
  }
  return best;
}

/**
 * Every badge earned so far, worked out from the data. The kudos email words each id on the
 * server (winWords in functions/src/email.ts): a new kind of badge needs words there too.
 */
export function earnedWins(input: WinsInput): Win[] {
  const wins: Win[] = [];

  for (const days of STREAK_MILESTONES) {
    if (input.bestStreak >= days) {
      wins.push({
        id: `streak-${days}`,
        title: `${days}-day streak`,
        body: `Logged ${days} days in a row`,
        icon: 'flame',
      });
    }
  }

  if (input.checkins.length > 0) {
    wins.push({
      id: 'checkin-1',
      title: 'First check-in',
      body: 'Your first monthly check-in',
      icon: 'calendar',
    });
  }
  const run = longestRun(input.checkins);
  for (const months of CHECKIN_RUNS) {
    if (run >= months) {
      wins.push({
        id: `checkin-${months}`,
        title: 'Steady planner',
        body: `${months} monthly check-ins in a row`,
        icon: 'calendar',
      });
    }
  }

  const debts = input.accounts.filter(isDebtAccount);
  const paidOff = debts.filter(
    (account) => account.openingBalanceCents > 0 && debtBalance(account, input.entries) <= 0,
  );
  if (paidOff.length > 0) {
    wins.push({
      id: 'debt-first',
      title: 'First debt paid off',
      body: `${paidOff[0].name} is paid off`,
      icon: 'trophy',
    });
  }
  const cards = debts.filter((account) => account.type === 'credit_card');
  if (cards.length > 0 && cards.every((card) => debtBalance(card, input.entries) <= 0)) {
    wins.push({
      id: 'cards-paid',
      title: 'Cards paid off',
      body: 'Every credit card is at $0',
      icon: 'card',
    });
  }
  if (debts.length > 0 && debts.every((debt) => debtBalance(debt, input.entries) <= 0)) {
    wins.push({ id: 'debt-free', title: 'Debt-free', body: 'No debt left', icon: 'trophy' });
  }

  for (const goal of input.goals) {
    const { share } = goalProgress(goal, input.accounts, input.entries);
    if (share >= 1) {
      wins.push({
        id: `goal-${goal.id}-100`,
        title: `${goal.name} reached`,
        body: 'Goal reached',
        icon: 'star',
      });
      continue;
    }
    const step = [...GOAL_STEPS].reverse().find((s) => share >= s);
    if (step) {
      const percent = Math.round(step * 100);
      wins.push({
        id: `goal-${goal.id}-${percent}`,
        title: `${goal.name} ${percent}%`,
        body: `${percent}% of the way there`,
        icon: 'piggy',
      });
    }
  }

  const finished = Object.keys(input.months)
    .filter((month) => month < input.currentMonth && input.months[month].entryCount > 0)
    .sort();
  if (finished.length >= 2) {
    const best = finished.reduce((a, b) =>
      moneyLeft(input.months[b]) > moneyLeft(input.months[a]) ? b : a,
    );
    if (moneyLeft(input.months[best]) > 0) {
      wins.push({
        id: `best-month-${best}`,
        title: 'Best month',
        body: `${formatMonth(best)}: your most money left`,
        icon: 'star',
      });
    }
  }
  for (const month of finished) {
    const plan = Object.entries(planForMonth(input.budgets, month)).filter(([, c]) => c > 0);
    if (plan.length === 0) continue;
    const spent = input.months[month].byCategory;
    if (plan.every(([id, planned]) => (spent[id] ?? 0) <= planned)) {
      wins.push({
        id: `under-plan-${month}`,
        title: 'Under plan',
        body: `Every category within plan in ${formatMonth(month)}`,
        icon: 'trophy',
      });
    }
  }
  return wins;
}

/** Badges still to win, with how to get them. Only ones that fit this household. */
export function lockedWins(input: WinsInput, earnedIds: Set<string>): Win[] {
  const has = (prefix: string) => [...earnedIds].some((id) => id.startsWith(prefix));
  const locked: Win[] = [];
  for (const days of STREAK_MILESTONES) {
    if (!earnedIds.has(`streak-${days}`)) {
      locked.push({
        id: `streak-${days}`,
        title: `${days}-day streak`,
        body: `Log something (or "Nothing spent today") ${days} days in a row`,
        icon: 'flame',
      });
    }
  }
  if (!earnedIds.has('checkin-1')) {
    locked.push({
      id: 'checkin-1',
      title: 'First check-in',
      body: 'Do the check-in at the end of the month',
      icon: 'calendar',
    });
  }
  if (!earnedIds.has('checkin-3')) {
    locked.push({
      id: 'checkin-3',
      title: 'Steady planner',
      body: 'Check in 3 months in a row',
      icon: 'calendar',
    });
  }
  const debts = input.accounts.filter(isDebtAccount);
  if (debts.length > 0 && !earnedIds.has('debt-first')) {
    locked.push({
      id: 'debt-first',
      title: 'First debt paid off',
      body: 'Pay one debt down to $0',
      icon: 'trophy',
    });
  }
  if (debts.some((d) => d.type === 'credit_card') && !earnedIds.has('cards-paid')) {
    locked.push({
      id: 'cards-paid',
      title: 'Cards paid off',
      body: 'Get every credit card to $0',
      icon: 'card',
    });
  }
  if (debts.length > 0 && !earnedIds.has('debt-free')) {
    locked.push({
      id: 'debt-free',
      title: 'Debt-free',
      body: 'Pay off every debt',
      icon: 'trophy',
    });
  }
  if (input.goals.length > 0 && !has('goal-')) {
    locked.push({
      id: 'goal-step',
      title: 'Goal 25%',
      body: 'Get a quarter of the way to a goal',
      icon: 'piggy',
    });
  }
  if (!has('under-plan-')) {
    locked.push({
      id: 'under-plan',
      title: 'Under plan',
      body: 'Finish a month with every category within plan',
      icon: 'trophy',
    });
  }
  if (!has('best-month-')) {
    locked.push({
      id: 'best-month',
      title: 'Best month',
      body: 'Your month with the most money left (after 2 full months)',
      icon: 'star',
    });
  }
  return locked;
}

/**
 * The newly earned badges (not in the record yet) and the record to save. With no record at
 * all (wins just arrived in the app) nothing is new: what's already true is saved quietly.
 */
export function newWins(
  wins: Win[],
  earned: Record<string, string> | null,
  today: string,
): { fresh: Win[]; earned: Record<string, string> } {
  const next = { ...(earned ?? {}) };
  const fresh: Win[] = [];
  for (const win of wins) {
    if (next[win.id]) continue;
    next[win.id] = today;
    if (earned) fresh.push(win);
  }
  return { fresh, earned: next };
}

/** Earned badges, newest first (by the day they were earned, then the catalog order). */
export function sortByEarned(wins: Win[], earned: Record<string, string>): Win[] {
  return wins
    .map((win, index) => ({ win, index, day: earned[win.id] ?? '' }))
    .sort((a, b) => b.day.localeCompare(a.day) || b.index - a.index)
    .map(({ win }) => win);
}
