import { categoryStatus } from '@/lib/money';
import type { Cents, MonthKey } from '@/types';
import { t } from '@/lib/i18n';

/**
 * How far a category has gone: 'near' from 80% of its plan, 'full' when it has used exactly
 * all of it, 'over' past 100%.
 */
export type AlertLevel = 'near' | 'full' | 'over';

/** What this person was already told this month, so each heads-up comes once. */
export interface AlertRecord {
  month: MonthKey;
  levels: Record<string, AlertLevel>;
}

export interface BudgetAlert {
  categoryId: string;
  level: AlertLevel;
}

const RANK: Record<AlertLevel, number> = { near: 1, full: 2, over: 3 };

/** The level each planned category has reached this month. Unplanned ones never alert. */
export function alertLevels(
  plannedCents: Record<string, Cents>,
  spentCents: Record<string, Cents>,
): Record<string, AlertLevel> {
  const out: Record<string, AlertLevel> = {};
  for (const [id, planned] of Object.entries(plannedCents)) {
    if (planned <= 0) continue;
    const { state, diffCents } = categoryStatus(planned, spentCents[id] ?? 0);
    if (state === 'over') out[id] = 'over';
    else if (diffCents === 0) out[id] = 'full';
    else if (state === 'heads_up') out[id] = 'near';
  }
  return out;
}

/** The share of its plan a category has used, in whole percent (rounded down, so 99.9% is 99%). */
export function spentPercent(plannedCents: Cents, spentCents: Cents): number {
  return plannedCents > 0 ? Math.floor((spentCents * 100) / plannedCents) : 0;
}

/**
 * Which heads-ups to send now, and the record to keep. A category alerts when it reaches a
 * higher level than it had: on_track -> near -> full -> over. Jumping straight past 100% sends only
 * "over". Going back down (an edited entry) is remembered too, so crossing again alerts again.
 *
 * With no record at all (the feature was just turned on), nothing is sent: the record starts
 * from where things are, so people don't get a burst of old news.
 */
export function nextAlerts(
  month: MonthKey,
  levels: Record<string, AlertLevel>,
  record: AlertRecord | null,
): { send: BudgetAlert[]; record: AlertRecord } {
  const next: AlertRecord = { month, levels };
  if (!record) return { send: [], record: next };
  const before = record.month === month ? record.levels : {};
  const send = Object.entries(levels)
    .filter(([id, level]) => RANK[level] > (before[id] ? RANK[before[id]] : 0))
    .map(([categoryId, level]) => ({ categoryId, level }));
  return { send, record: next };
}

/** Lock-screen text: no amounts, and no scolding (over budget is a nudge). */
export function alertText(
  name: string,
  level: AlertLevel,
  monthName: string,
  percent: number,
): { title: string; body: string } {
  const whose = t('notify.monthWhose', { month: monthName });
  if (level === 'over') {
    return { title: t('notify.over', { name }), body: t('notify.overBody', { name, whose }) };
  }
  if (level === 'full') {
    return { title: t('notify.full', { name }), body: t('notify.fullBody', { name, whose }) };
  }
  return {
    title: t('notify.near', { name }),
    // The real share when it was crossed (80% to 99%), never a fixed "80%".
    body: t('notify.nearBody', { name, whose, percent: Math.min(99, Math.max(80, percent)) }),
  };
}
