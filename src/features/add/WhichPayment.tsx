import { StyleSheet, View } from 'react-native';

import { AppText, Chip, MissingBox } from '@/components';
import { shortDate } from '@/features/debts/logic';
import { useT } from '@/lib/i18n';
import { formatMonth, monthOfDateKey } from '@/lib/money';
import { space } from '@/theme';
import type { DateKey, RecurringItem } from '@/types';

/**
 * Quick add, a payment that pays a bill while an earlier due date this month is still open
 * (Josue's rule): "Which payment is this?" December's (due Dec 1) or January's (the next one).
 * Nothing is picked for the person; Save asks for it.
 */
export function WhichPayment({
  item,
  earlier,
  forEarlier,
  onPick,
  missing,
}: {
  item: RecurringItem;
  earlier: DateKey;
  /** True: the earlier one; false: the next one; null: not picked yet. */
  forEarlier: boolean | null;
  onPick: (forEarlier: boolean) => void;
  missing: boolean;
}) {
  const t = useT();
  const label = (date: DateKey) =>
    t('bills.whichFor', {
      month: formatMonth(monthOfDateKey(date), 'MMMM'),
      date: shortDate(date),
    });
  return (
    <MissingBox missing={missing} style={styles.group}>
      <AppText variant="caption" color="inkMuted">
        {t('bills.whichTitle', { name: item.name })}
      </AppText>
      <View style={styles.row} accessibilityRole="radiogroup">
        <Chip label={label(earlier)} selected={forEarlier === true} onPress={() => onPick(true)} />
        <Chip
          label={label(item.nextDate)}
          selected={forEarlier === false}
          onPress={() => onPick(false)}
        />
      </View>
    </MissingBox>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
