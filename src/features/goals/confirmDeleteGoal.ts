import { Alert } from 'react-native';

import { deleteGoal, reportWriteError } from '@/lib/firebase';
import type { Goal } from '@/types';

/**
 * Ask, then delete a goal (Goals list, a goal's page, or its debt's page). Only the goal goes:
 * money already saved stays in its savings account, and a debt and its payments stay.
 * `onDeleted` runs right after (e.g. to leave the goal's page). Not awaited: works offline.
 */
export function confirmDeleteGoal(
  hid: string,
  goal: Pick<Goal, 'id' | 'name' | 'type'>,
  onDeleted?: () => void,
): void {
  Alert.alert(
    `Delete “${goal.name}”?`,
    goal.type === 'save'
      ? 'The goal goes away. Money you already put in stays in your savings (Debts and savings).'
      : 'The goal goes away. The debt and its payments stay.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteGoal(hid, goal.id).catch(reportWriteError('deleteGoal'));
          onDeleted?.();
        },
      },
    ],
  );
}
