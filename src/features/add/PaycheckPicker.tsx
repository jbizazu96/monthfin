import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Chip, DateField, MissingBox } from '@/components';
import { formatDate, monthInText, parseDateKey } from '@/lib/money';
import { useT } from '@/lib/i18n';
import { colors, sizes, space } from '@/theme';
import type { DateKey, MonthKey, RecurringItem } from '@/types';

import { shortDate } from '@/features/debts/logic';
import { paidOnChoices, type PaydayChoice } from '@/features/paydays/logic';

const dayChip = (date: DateKey, pattern: string) => formatDate(parseDateKey(date), pattern);

/**
 * Quick add's paycheck part (Josue's rule: a paycheck needs its date, and it is one of the
 * paycheck's paydays): whose paycheck when there is more than one, which payday of the month
 * (logged ones show "Received" and can't be picked), the day it really came in (a few days
 * either side, within the month), "Another day" for anything else, and where to log another
 * month's pay. The rules are in features/paydays/logic.ts.
 */
export function PaycheckPicker({
  paychecks,
  paycheckId,
  onPickPaycheck,
  choices,
  payday,
  onPickPayday,
  paidOn,
  onPickPaidOn,
  onAnotherDay,
  month,
  today,
  missing,
  onOtherIncome,
}: {
  paychecks: RecurringItem[];
  paycheckId: string | null;
  onPickPaycheck: (id: string) => void;
  choices: PaydayChoice[];
  payday: DateKey | null;
  onPickPayday: (date: DateKey) => void;
  paidOn: DateKey | null;
  onPickPaidOn: (date: DateKey) => void;
  onAnotherDay: (date: DateKey) => void;
  month: MonthKey;
  today: DateKey;
  missing: 'paycheck' | 'payday' | null;
  /** Switch to Other income (shown when no payday is left to log this month). */
  onOtherIncome?: () => void;
}) {
  const t = useT();
  const monthEnd = `${month}-31`;
  const latest = today < monthEnd ? today : monthEnd;
  const noneOpen = !choices.some((c) => !c.received);
  const current = paychecks.find((item) => item.id === paycheckId);
  return (
    <View style={styles.section}>
      {paychecks.length > 1 ? (
        <MissingBox missing={missing === 'paycheck'} style={styles.group}>
          <AppText variant="caption" color="inkMuted">
            {t('add.whosePaycheck')}
          </AppText>
          <View style={styles.row} accessibilityRole="radiogroup">
            {paychecks.map((item) => (
              <Chip
                key={item.id}
                label={item.name}
                selected={item.id === paycheckId}
                onPress={() => onPickPaycheck(item.id)}
              />
            ))}
          </View>
        </MissingBox>
      ) : null}

      {paycheckId ? (
        <MissingBox missing={missing === 'payday'} style={styles.group}>
          <AppText variant="caption" color="inkMuted">
            {t('add.whichPayday')}
          </AppText>
          {noneOpen ? (
            // Every payday is in (or none has come yet): say so, and offer Other income for
            // extra pay, instead of asking for a payday that can't be picked.
            <View style={styles.hint}>
              <AppText variant="caption" color="inkMuted">
                {t(choices.length > 0 ? 'add.allPaydaysLogged' : 'add.noPaydayYet', {
                  month: monthInText(month, 'MMMM'),
                  name: current?.name ?? '',
                })}
              </AppText>
              {onOtherIncome ? (
                <Button label={t('add.useOtherIncome')} variant="text" onPress={onOtherIncome} />
              ) : null}
            </View>
          ) : null}
          <View style={styles.row} accessibilityRole="radiogroup">
            {choices.map((choice) =>
              choice.received ? (
                // Already logged: shown so people see it's in, but it can't be picked again.
                <View
                  key={choice.date}
                  style={styles.received}
                  accessible
                  accessibilityLabel={`${dayChip(choice.date, t('dates.dayLong'))}, ${t('add.paydayReceived')}`}
                >
                  <Check size={sizes.iconSmall} color={colors.evergreen} strokeWidth={2.5} />
                  <AppText variant="label" color="inkMuted">
                    {dayChip(choice.date, t('dates.dayShort'))} · {t('add.paydayReceived')}
                  </AppText>
                </View>
              ) : (
                <Chip
                  key={choice.date}
                  label={dayChip(choice.date, t('dates.dayShort'))}
                  accessibilityLabel={dayChip(choice.date, t('dates.dayLong'))}
                  selected={choice.date === payday}
                  onPress={() => onPickPayday(choice.date)}
                />
              ),
            )}
          </View>
          {payday ? (
            <>
              <AppText variant="caption" color="inkMuted">
                {t('add.paidOn')}
              </AppText>
              <View style={styles.row} accessibilityRole="radiogroup">
                {paidOnChoices(payday, today).map((date) => (
                  <Chip
                    key={date}
                    label={date === today ? t('dates.today') : shortDate(date)}
                    accessibilityLabel={dayChip(date, t('dates.dayLong'))}
                    selected={date === paidOn}
                    onPress={() => onPickPaidOn(date)}
                  />
                ))}
              </View>
            </>
          ) : null}
          <DateField
            label={t('add.anotherDay')}
            value={null}
            placeholder={t('add.anotherDayPick')}
            min={`${month}-01`}
            max={latest}
            onChange={onAnotherDay}
          />
          <AppText variant="caption" color="inkMuted">
            {t('add.paidEarlier')}
          </AppText>
        </MissingBox>
      ) : null}
    </View>
  );
}

/** A Paycheck category with no repeating paycheck behind it: offer to add one. */
export function NoPaycheckHint() {
  const t = useT();
  return (
    <View style={styles.hint}>
      <AppText variant="caption" color="inkMuted">
        {t('add.noPaycheckYet')}
      </AppText>
      <Button
        label={t('add.addToPaychecks')}
        variant="text"
        onPress={() => router.push({ pathname: '/bills/new', params: { kind: 'income' } })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.md },
  group: { gap: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  received: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.md,
    minHeight: sizes.touchTarget,
  },
  hint: { gap: space.xs, alignItems: 'flex-start' },
});
