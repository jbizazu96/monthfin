import { StyleSheet } from 'react-native';

import { AppText, Button, Card } from '@/components';
import {
  createRecurring,
  reportWriteError,
  snoozeBillHint,
  useBillHintSnoozes,
  useCategories,
  useEntriesInMonth,
  useRecurring,
  useReminderSettings,
} from '@/lib/firebase';
import { addMonthsToKey, formatMoney, monthOfDateKey } from '@/lib/money';
import { showToast } from '@/lib/toast';
import { space } from '@/theme';
import type { DateKey } from '@/types';

import { shortDate } from '@/features/debts/logic';

import { billSuggestions } from './suggest';

/**
 * Home: "Looks like a monthly bill". When the same spending shows up two months in a row
 * (rent, phone, a subscription), ask once whether to make it a repeating bill. "Make it a bill"
 * adds it to Bills (with its reminder); "Not now" hides it for a while. One card at a time.
 */
export function BillHintCard({ hid, uid, today }: { hid: string; uid: string; today: DateKey }) {
  const month = monthOfDateKey(today);
  const thisMonth = useEntriesInMonth(hid, month);
  const lastMonth = useEntriesInMonth(hid, addMonthsToKey(month, -1));
  const monthBefore = useEntriesInMonth(hid, addMonthsToKey(month, -2));
  const recurring = useRecurring(hid);
  const categories = useCategories(hid);
  const snoozed = useBillHintSnoozes(uid);
  const reminders = useReminderSettings(uid);

  if (!thisMonth || !lastMonth || !monthBefore || !recurring || !categories || !snoozed) {
    return null;
  }
  const names = Object.fromEntries(categories.map((c) => [c.id, c.name]));
  const [hint] = billSuggestions(
    [...thisMonth, ...lastMonth, ...monthBefore],
    recurring,
    today,
    snoozed,
    names,
  );
  if (!hint) return null;

  const amount = formatMoney(hint.amountCents);
  const [first, second] = hint.dates;

  function makeBill() {
    if (!hint) return;
    // Not awaited: saved on the phone at once, sent when online. Reminders follow on their own.
    createRecurring(hid, {
      name: hint.name,
      template: {
        type: 'expense',
        amountCents: hint.amountCents,
        categoryId: hint.categoryId,
        memberId: uid,
      },
      frequency: 'monthly',
      dueDay: hint.dueDay,
      nextDate: hint.nextDate,
      remind: reminders?.bills ?? true,
    }).catch(reportWriteError('createRecurring'));
    showToast(
      'Added to Bills',
      `${hint.name} repeats every month, next on ${shortDate(hint.nextDate)}.`,
    );
  }

  return (
    <Card tone="mint" style={styles.card}>
      <AppText variant="h2" accessibilityRole="header">
        Is {hint.name} a monthly bill?
      </AppText>
      <AppText color="inkMuted">
        You paid {amount} on {shortDate(first)} and {shortDate(second)}.{' '}
        {reminders?.bills === false
          ? `Make it a bill so it shows in Bills, next on ${shortDate(hint.nextDate)}.`
          : `Make it a bill and we’ll remind you before ${shortDate(hint.nextDate)}.`}
      </AppText>
      <Button label="Make it a bill" onPress={makeBill} />
      <Button
        variant="text"
        label="Not now"
        accessibilityHint="Hides this for 3 months"
        onPress={() =>
          snoozeBillHint(uid, hint.key, today).catch(reportWriteError('snoozeBillHint'))
        }
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm },
});
