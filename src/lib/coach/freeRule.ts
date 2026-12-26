import { COACH_FREE_DEFAULT, COACH_PRO_QUESTIONS, type FreeRule } from './constants';

// MonthFin Essential's Coach questions (the rule from the admin dashboard, kept here so every text about it (Meet
// Coach, the pill, the plans) says the same number. `useAppConfig` sets it each time
// `config/app` changes; until then it is the default (30 a month).
let current: FreeRule = COACH_FREE_DEFAULT;

export function setCoachFreeRule(rule: FreeRule): void {
  current = rule;
}

export function coachFreeRule(): FreeRule {
  return current;
}

// MonthFin Pro's questions a month, from the dashboard too (120 until `config/app` is read).
let proLimit = COACH_PRO_QUESTIONS;

export function setCoachProLimit(limit: number): void {
  proLimit = limit;
}

export function coachProLimit(): number {
  return proLimit;
}

/** The period free questions count in: 'YYYY-MM' (month) or 'YYYY-MM-DD' (day). */
export function freeKey(period: FreeRule['period'], today: string): string {
  return period === 'day' ? today : today.slice(0, 7);
}

/** The period a plan's questions count in: MonthFin Pro's month is 'pro:YYYY-MM'. */
export function planKey(plan: 'free' | 'pro', period: FreeRule['period'], today: string): string {
  return plan === 'pro' ? `pro:${today.slice(0, 7)}` : freeKey(period, today);
}
