import { Wallet } from 'lucide-react-native';
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Button, DayPicker, DialogHost, MoneyInput, SegmentedControl } from '@/components';
import { recordPayday, reportWriteError, skipPayday, useRecurring } from '@/lib/firebase';
import { useFeature } from '@/lib/appConfig';
import { useToday } from '@/lib/hooks/useToday';
import { askToSave } from '@/lib/hooks/useUnsavedChanges';
import { formatDate, formatMonth, monthInText, parseDateKey } from '@/lib/money';
import { colors, radius, screenPadding, sizes, space } from '@/theme';
import type { Cents, DateKey, RecurringItem } from '@/types';

import { countInChoices, duePaychecks, isFirstPayday, paidOnDays, recordedPayDate } from './logic';
import { useReminderSync } from './useReminderSync';
import { setTourBlocked } from '@/features/tour/store';
import { t, useT } from '@/lib/i18n';
import { NoRevealProvider } from '@/components/revealMissing';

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
  useReminderSync(uid, householdId, items, today);

  // Answered or "not yet" in this session: hidden until the app restarts or the date moves on.
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());
  const due = duePaychecks(items ?? [], today).filter((item) => !hidden.has(occurrence(item)));
  // The popup can be turned off on the admin dashboard; Paychecks' "Enter" still works.
  const popupOn = useFeature('paydayPopup');
  const item = popupOn ? due[0] : undefined;

  // The first-open tour waits while paychecks are still loading or one is being asked about.
  const waiting = items === undefined || item !== undefined;
  useEffect(() => {
    setTourBlocked(waiting);
    return () => setTourBlocked(false);
  }, [waiting]);

  const hide = (target: RecurringItem) =>
    setHidden((current) => new Set(current).add(occurrence(target)));

  return (
    <PaydaySheet
      householdId={householdId}
      uid={uid}
      item={item}
      today={today}
      position={due.length > 1 ? t('paychecks.position', { n: 1, count: due.length }) : null}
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
      <NoRevealProvider value={null}>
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
      </NoRevealProvider>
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
  useT();
  const insets = useSafeAreaInsets();
  const [amount, setAmount] = useState<Cents | null>(item.template.amountCents || null);
  // Entered early ("Enter" opens 2 days before payday): today until the money is there.
  const start = item.nextDate > today ? today : item.nextDate;
  const [date, setDate] = useState<DateKey>(start);
  const [error, setError] = useState<string | null>(null);
  const early = item.nextDate > today;
  const expected = formatDate(parseDateKey(item.nextDate), t('dates.weekdayDayLong'));
  // Paid last month: count it there, or in this month (it often pays for this one). The last
  // paycheck typed in onboarding starts on this month, so the budget doesn't start at $0.
  const choices = countInChoices(date, today);
  const [countNow, setCountNow] = useState(isFirstPayday(item.id));
  const countIn = choices ? choices[countNow ? 1 : 0] : null;
  const recordedOn = countIn ? recordedPayDate(date, countIn) : date;

  function save(): boolean {
    if (!amount || amount <= 0) {
      setError(t('paychecks.noAmount'));
      return false;
    }
    onSave(amount, recordedOn);
    return true;
  }

  /** "Not paid yet" or back: if the amount or date was changed, ask YES / NO to save it. */
  function notYet() {
    const changed = amount !== (item.template.amountCents || null) || date !== start;
    if (changed) askToSave(save, onNotYet, { title: t('paychecks.saveThis') });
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
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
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
            {early ? t('paychecks.enterTitle') : t('paychecks.payday')}
          </AppText>
          <AppText color="inkMuted">
            {item.nextDate === today
              ? t(early ? 'paychecks.expectedToday' : 'paychecks.wasToday', { name: item.name })
              : t(early ? 'paychecks.expectedOn' : 'paychecks.wasOn', {
                  name: item.name,
                  date: expected,
                })}
          </AppText>
        </View>
        <View style={styles.field}>
          <AppText variant="label" color="inkMuted">
            {t('paychecks.amountReceived')}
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
            accessibilityLabel={t('paychecks.amountFor', { name: item.name })}
          />
        </View>
        <DayPicker
          label={t('paychecks.paidOn')}
          value={date}
          onChange={setDate}
          today={today}
          days={paidOnDays(item.nextDate, today)}
          direction="back"
        />
        {choices ? (
          <View style={styles.field}>
            <AppText variant="label" color="inkMuted">
              {t('paychecks.countIn')}
            </AppText>
            <SegmentedControl
              accessibilityLabel={t('paychecks.countIn')}
              options={choices.map((month, index) => ({
                value: index === 1 ? 'now' : 'paid',
                label: formatMonth(month),
              }))}
              value={countNow ? 'now' : 'paid'}
              onChange={(value) => setCountNow(value === 'now')}
            />
            {recordedOn !== date ? (
              <AppText variant="caption" color="inkMuted">
                {t('paychecks.countInNote', {
                  date: formatDate(parseDateKey(recordedOn), t('dates.monthDay')),
                  month: monthInText(choices[1]),
                })}
              </AppText>
            ) : null}
          </View>
        ) : null}
        {error ? (
          <AppText color="overInk" accessibilityLiveRegion="polite">
            {error}
          </AppText>
        ) : null}
        <Button label={t('paychecks.savePaycheck')} onPress={save} />
        <View style={styles.row}>
          <Button
            variant="text"
            label={t('paychecks.notYet')}
            onPress={notYet}
            style={styles.half}
          />
          <Button
            variant="text"
            label={t('paychecks.skip')}
            onPress={onSkip}
            accessibilityHint={t('paychecks.skipHint')}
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
