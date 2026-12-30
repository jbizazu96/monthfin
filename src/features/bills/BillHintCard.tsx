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

import { useAskFirst } from '@/features/home/asks/useAskFirst';

import { billSuggestions } from './suggest';
import { useT } from '@/lib/i18n';

/**
 * Home: "Looks like a monthly bill". When the same spending shows up two months in a row
 * (rent, phone, a subscription), ask once, in a popup, whether to make it a repeating bill. After
 * "Later" it stays here as a card. "Make it a bill" adds it to Bills (with its reminder); "Not
 * now" on the card hides it for a while. One at a time.
 */
export function BillHintCard({ hid, uid, today }: { hid: string; uid: string; today: DateKey }) {
  const t = useT();
  const month = monthOfDateKey(today);
  const thisMonth = useEntriesInMonth(hid, month);
  const lastMonth = useEntriesInMonth(hid, addMonthsToKey(month, -1));
  const monthBefore = useEntriesInMonth(hid, addMonthsToKey(month, -2));
  const recurring = useRecurring(hid);
  const categories = useCategories(hid);
  const snoozed = useBillHintSnoozes(uid);
  const reminders = useReminderSettings(uid);

  const loaded = thisMonth && lastMonth && monthBefore && recurring && categories && snoozed;
  const hint = loaded
    ? billSuggestions(
        [...thisMonth, ...lastMonth, ...monthBefore],
        recurring,
        today,
        snoozed,
        Object.fromEntries(categories.map((c) => [c.id, c.name])),
      )[0]
    : undefined;
  const title = hint ? t('cards.billHintTitle', { name: hint.name }) : '';
  const message = hint
    ? [
        t('cards.billHintPaid', {
          amount: formatMoney(hint.amountCents),
          first: shortDate(hint.dates[0]),
          second: shortDate(hint.dates[1]),
        }),
        t(reminders?.bills === false ? 'cards.billHintNoRemind' : 'cards.billHintRemind', {
          date: shortDate(hint.nextDate),
        }),
      ].join(' ')
    : '';
  // Asked in a popup first; the card is for later.
  const showCard = useAskFirst(
    uid,
    hint
      ? {
          kind: 'bill',
          key: `bill-${hint.key}`,
          title,
          message,
          confirmLabel: t('cards.makeBill'),
          onConfirm: makeBill,
        }
      : null,
  );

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
      remind: true,
    }).catch(reportWriteError('createRecurring'));
    showToast(
      t('cards.addedToBills'),
      t('cards.repeatsNext', { name: hint.name, date: shortDate(hint.nextDate) }),
    );
  }

  if (!hint || !showCard) return null;
  return (
    <Card tone="mint" style={styles.card}>
      <AppText variant="h2" accessibilityRole="header">
        {title}
      </AppText>
      <AppText color="inkMuted">{message}</AppText>
      <Button label={t('cards.makeBill')} onPress={makeBill} />
      <Button
        variant="text"
        label={t('cards.notNow')}
        accessibilityHint={t('cards.notNowHint')}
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
