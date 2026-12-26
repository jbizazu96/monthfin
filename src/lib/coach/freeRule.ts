import { COACH_FREE_DEFAULT, type FreeRule } from './constants';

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

/** The period free questions count in: 'YYYY-MM' (month) or 'YYYY-MM-DD' (day). */
export function freeKey(period: FreeRule['period'], today: string): string {
  return period === 'day' ? today : today.slice(0, 7);
}
