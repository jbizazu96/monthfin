import { format } from 'date-fns';
import { Wallet } from 'lucide-react-native';
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Button, DayPicker, DialogHost, MoneyInput } from '@/components';
import { recordPayday, reportWriteError, skipPayday, useRecurring } from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import { askToSave } from '@/lib/hooks/useUnsavedChanges';
import { parseDateKey } from '@/lib/money';
import { colors, radius, screenPadding, sizes, space } from '@/theme';
import type { Cents, DateKey, RecurringItem } from '@/types';

import { duePaychecks, paidOnDays } from './logic';
import { useReminderSync } from './useReminderSync';

interface Props {
  householdId: string;
  uid: string;
}

/** One payday occurrence: the same paycheck comes back with a new date each period. */
const occurrence = (item: RecurringItem) => `${item.id}@${item.nextDate}`;

/**
 * On payday, asks for the real amount and date of each paycheck and records it in that month.
 * Shown over the tabs whenever a paycheck's predicted day has come. For a couple, each
 * paycheck is asked about on its own; whoever answers first logs it for the household.
 */
export function PaydayPrompt({ householdId, uid }: Props) {
  const today = useToday();
  const items = useRecurring(householdId);
  useReminderSync(uid, items, today);

  // Answered or "not yet" in this session: hidden until the app restarts or the date moves on.
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());
  const due = duePaychecks(items ?? [], today).filter((item) => !hidden.has(occurrence(item)));
  const item = due[0];

  const hide = (target: RecurringItem) =>
    setHidden((current) => new Set(current).add(occurrence(target)));

  return (
    <PaydaySheet
      householdId={householdId}
      uid={uid}
      item={item}
      today={today}
      position={due.length > 1 ? `1 of ${due.length}` : null}
      onDone={() => item && hide(item)}
    />
  );
}

/**
 * The payday form in a bottom sheet, for one paycheck's next payday: the popup on payday, and
 * "Log it" on the Paychecks page. Saving records it; "No paycheck this time" skips it.
 */
export function PaydaySheet({
  householdId,
  uid,
  item,
  today,
  position = null,
  onDone,
}: {
  householdId: string;
  uid: string;
  item: RecurringItem | undefined;
  today: DateKey;
  position?: string | null;
  onDone: () => void;
}) {
  // Android's back button goes through the form, so it can ask before losing a changed amount.
  const leaveRef = useRef<() => void>(onDone);

  return (
    <Modal
      visible={item !== undefined}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={() => leaveRef.current()}
    >
      <KeyboardAvoidingView
        style={styles.scrim}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {item ? (
          <PaydayForm
            key={occurrence(item)}
            item={item}
            today={today}
            position={position}
            onSave={(amountCents, date) => {
              onDone();
              recordPayday(householdId, item, { amountCents, date, memberId: uid }).catch(
                reportWriteError('recordPayday'),
              );
            }}
            onNotYet={onDone}
            leaveRef={leaveRef}
            onSkip={() => {
              onDone();
              skipPayday(householdId, item).catch(reportWriteError('skipPayday'));
            }}
          />
        ) : null}
        {/* "Save this paycheck?" opens over this popup. */}
        {item ? <DialogHost /> : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

interface FormProps {
  item: RecurringItem;
  today: DateKey;
  position: string | null;
  onSave: (amountCents: Cents, date: DateKey) => void;
  onNotYet: () => void;
  onSkip: () => void;
  leaveRef: MutableRefObject<() => void>;
}

function PaydayForm({ item, today, position, onSave, onNotYet, onSkip, leaveRef }: FormProps) {
  const insets = useSafeAreaInsets();
  const [amount, setAmount] = useState<Cents | null>(item.template.amountCents || null);
  // Entered early ("Enter" opens 2 days before payday): today until the money is there.
  const start = item.nextDate > today ? today : item.nextDate;
  const [date, setDate] = useState<DateKey>(start);
  const [error, setError] = useState<string | null>(null);
  const early = item.nextDate > today;
  const expected = format(parseDateKey(item.nextDate), 'EEEE, MMM d');

  function save(): boolean {
    if (!amount || amount <= 0) {
      setError('Enter how much came in.');
      return false;
    }
    onSave(amount, date);
    return true;
  }

  /** "Not paid yet" or back: if the amount or date was changed, ask YES / NO to save it. */
  function notYet() {
    const changed = amount !== (item.template.amountCents || null) || date !== start;
    if (changed) askToSave(save, onNotYet, { title: 'Save this paycheck?' });
    else onNotYet();
  }

  useEffect(() => {
    leaveRef.current = notYet;
  });

  return (
    <View
      style={[styles.sheet, { paddingBottom: insets.bottom + space.lg }]}
      accessibilityViewIsModal
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.top}>
          <View style={styles.icon}>
            <Wallet size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
          </View>
          {position ? (
            <AppText variant="caption" color="inkMuted">
              {position}
            </AppText>
          ) : null}
        </View>
        <View style={styles.intro}>
          <AppText variant="h1" accessibilityRole="header">
            {early ? 'Enter your paycheck' : 'Payday!'}
          </AppText>
          <AppText color="inkMuted">
            {item.name} {early ? 'is' : 'was'} expected{' '}
            {item.nextDate === today ? 'today' : `on ${expected}`}. Pay can change, so enter what
            really came in.
          </AppText>
        </View>
        <View style={styles.field}>
          <AppText variant="label" color="inkMuted">
            Amount received
          </AppText>
          <MoneyInput
            size="field"
            placeholder={200000}
            cents={amount}
            error={!!error}
            onChange={(cents) => {
              setAmount(cents);
              setError(null);
            }}
            accessibilityLabel={`Amount received for ${item.name}`}
          />
        </View>
        <DayPicker
          label="Paid on"
          value={date}
          onChange={setDate}
          today={today}
          days={paidOnDays(item.nextDate, today)}
          direction="back"
        />
        {error ? (
          <AppText color="overInk" accessibilityLiveRegion="polite">
            {error}
          </AppText>
        ) : null}
        <Button label="Save paycheck" onPress={save} />
        <View style={styles.row}>
          <Button variant="text" label="Not paid yet" onPress={notYet} style={styles.half} />
          <Button
            variant="text"
            label="No paycheck this time"
            onPress={onSkip}
            accessibilityHint="Skips this payday without recording anything"
            style={styles.half}
          />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  sheet: {
    backgroundColor: colors.linen,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    maxHeight: '90%',
  },
  content: { padding: screenPadding, gap: space.lg },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  icon: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.mintWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  intro: { gap: space.sm },
  field: { gap: space.xs + 2 },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  half: { flexGrow: 1 },
});
