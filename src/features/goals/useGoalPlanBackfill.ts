import { useEffect } from 'react';

import { reportWriteError, setGoalMonthly } from '@/lib/firebase';
import { toMonthKey } from '@/lib/money';
import type { Account, Entry, Goal } from '@/types';

import { goalsMissingPlan } from './logic';

/** Goals already given a plan this session, so the write isn't repeated while it syncs. */
const done = new Set<string>();

/**
 * One-time fix for savings goals made before goals stored a monthly plan: once everything has
 * loaded, save each one's pace this month as its plan. Runs from Home, which every session opens.
 */
export function useGoalPlanBackfill(
  hid: string,
  goals: Goal[] | undefined,
  accounts: Account[] | undefined,
  entries: Entry[] | undefined,
): void {
  useEffect(() => {
    if (!hid || !goals || !accounts || !entries) return;
    for (const { id, monthlyCents } of goalsMissingPlan(
      goals,
      accounts,
      entries,
      toMonthKey(new Date()),
    )) {
      if (done.has(id)) continue;
      done.add(id);
      setGoalMonthly(hid, id, monthlyCents).catch(reportWriteError('setGoalMonthly'));
    }
  }, [hid, goals, accounts, entries]);
}
