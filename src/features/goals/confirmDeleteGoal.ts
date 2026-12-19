import { confirmDanger } from '@/lib/dialog';
import { deleteGoal, reportWriteError } from '@/lib/firebase';
import { formatMoney } from '@/lib/money';
import type { Account, Entry, Goal, RecurringItem } from '@/types';

import { goalRemoval } from './logic';
import { t } from '@/lib/i18n';

/** What the delete needs to know to remove a goal everywhere. */
export interface GoalDeleteData {
  goals: Goal[];
  accounts: Account[];
  entries: Entry[];
  recurring: RecurringItem[];
}

/**
 * Ask, then delete a goal (Goals list, a goal's page, or its debt's page). A savings goal takes
 * its savings account and repeating deposits with it; past deposits stay in their months. A
 * pay-off goal goes alone: the debt and its payments stay. `onDeleted` runs right after (e.g.
 * to leave the goal's page). Not awaited: works offline.
 */
export function confirmDeleteGoal(
  hid: string,
  goal: Goal,
  data: GoalDeleteData,
  onDeleted?: () => void,
): void {
  const removal = goalRemoval(goal, data.goals, data.accounts, data.entries, data.recurring);
  const message =
    goal.type === 'pay_off'
      ? t('goals.deletePayOff')
      : removal.savedCents > 0
        ? t('goals.deleteSaved', { amount: formatMoney(removal.savedCents) })
        : t('goals.deleteSave');
  confirmDanger({
    title: t('goals.deleteTitle', { name: goal.name }),
    message,
    onConfirm: () => {
      deleteGoal(hid, goal.id, removal).catch(reportWriteError('deleteGoal'));
      onDeleted?.();
    },
  });
}
