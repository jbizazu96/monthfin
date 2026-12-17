import { Alert } from 'react-native';

import { deleteGoal, reportWriteError } from '@/lib/firebase';
import { formatMoney } from '@/lib/money';
import type { Account, Entry, Goal, RecurringItem } from '@/types';

import { goalRemoval } from './logic';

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
      ? 'The goal goes away. The debt and its payments stay.'
      : removal.savedCents > 0
        ? `The goal and its savings (${formatMoney(removal.savedCents)}) go away from Debts and savings. Past months still count those deposits.`
        : 'The goal and its savings account go away.';
  Alert.alert(`Delete “${goal.name}”?`, message, [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Delete',
      style: 'destructive',
      onPress: () => {
        deleteGoal(hid, goal.id, removal).catch(reportWriteError('deleteGoal'));
        onDeleted?.();
      },
    },
  ]);
}
