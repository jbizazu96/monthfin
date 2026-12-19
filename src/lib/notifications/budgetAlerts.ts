import { categoryStatus } from '@/lib/money';
import type { Cents, MonthKey } from '@/types';
import { t } from '@/lib/i18n';

/** How far a category has gone: 'near' at 80% of its plan, 'over' past 100%. */
export type AlertLevel = 'near' | 'over';

/** What this person was already told this month, so each heads-up comes once. */
export interface AlertRecord {
  month: MonthKey;
  levels: Record<string, AlertLevel>;
}

export interface BudgetAlert {
  categoryId: string;
  level: AlertLevel;
}

const RANK: Record<AlertLevel, number> = { near: 1, over: 2 };

/** The level each planned category has reached this month. Unplanned ones never alert. */
export function alertLevels(
  plannedCents: Record<string, Cents>,
  spentCents: Record<string, Cents>,
): Record<string, AlertLevel> {
  const out: Record<string, AlertLevel> = {};
  for (const [id, planned] of Object.entries(plannedCents)) {
    if (planned <= 0) continue;
    const { state } = categoryStatus(planned, spentCents[id] ?? 0);
    if (state === 'over') out[id] = 'over';
    else if (state === 'heads_up') out[id] = 'near';
  }
  return out;
}

/**
 * Which heads-ups to send now, and the record to keep. A category alerts when it reaches a
 * higher level than it had: on_track -> near -> over. Jumping straight past 100% sends only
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
): { title: string; body: string } {
  return level === 'over'
    ? {
        title: t('notify.over', { name }),
        body: t('notify.overBody', { name, whose: t('notify.monthWhose', { month: monthName }) }),
      }
    : {
        title: t('notify.near', { name }),
        body: t('notify.nearBody', { name, whose: t('notify.monthWhose', { month: monthName }) }),
      };
}
