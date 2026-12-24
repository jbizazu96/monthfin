import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import {
  AmountPad,
  AppText,
  Button,
  CheckRow,
  Chip,
  DayPicker,
  NavHeader,
  Screen,
  TextField,
} from '@/components';
// Its own import: the animation library would load in every test that uses the components.
import { GlassSwitch } from '@/components/GlassSwitch';
import {
  createPayment,
  createEntry,
  createEntryForNewGoalSavings,
  reportWriteError,
  useAccounts,
  useBalanceEntries,
  useCategories,
  useGoals,
  useRecurring,
  useReminderSettings,
} from '@/lib/firebase';
import { askYesNo } from '@/lib/dialog';
import { useToday } from '@/lib/hooks/useToday';
import { showToast } from '@/lib/toast';
import {
  amountTextToCents,
  debtBalance,
  formatMoney,
  isDebtAccount,
  isValidDateKey,
} from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { goBack } from '@/lib/navigation';
import { colors, radius, sizes, space } from '@/theme';
import type { DateKey, EntryType } from '@/types';

import { billForPayment } from '@/features/bills/logic';
import { billName, matchingBill } from '@/features/bills/suggest';
import { CategoryField } from '@/features/categories/CategoryField';
import { paymentCoversBill, repeatFrom, repeatingPayment, shortDate } from '@/features/debts/logic';

import { dateChipLabel, entryTypeFor, visibleChoices, type Choice, type Kind } from './logic';
import { useT, type TextKey } from '@/lib/i18n';

const KINDS: { value: Kind; label: TextKey }[] = [
  { value: 'expense', label: 'add.expense' },
  { value: 'income', label: 'add.income' },
  { value: 'debt', label: 'add.debt' },
  { value: 'savings', label: 'add.savings' },
];

/** Debt and Savings go both ways; the first option is the usual one. */
const DIRECTIONS: Partial<Record<Kind, { value: EntryType; label: TextKey }[]>> = {
  debt: [
    { value: 'debt_payment', label: 'add.payment' },
    { value: 'new_debt', label: 'add.borrowed' },
  ],
  savings: [
    { value: 'savings_deposit', label: 'add.putIn' },
    { value: 'savings_withdrawal', label: 'add.tookOut' },
  ],
};

/** Marks a savings goal that has no savings account yet, among the Savings choices. */
const GOAL_PREFIX = 'goal:';

/** How many days back the date chips go. */
const DAYS_BACK = 31;

/**
 * Mockup 12: Quick add. Pick the kind, type the amount, tap a category and Save.
 * Saving writes the entry and its month totals in one batch (src/lib/firebase/entries.ts),
 * without waiting for the server, so it works offline and closes at once.
 *
 * Layout: the amount stays at the top and the number pad at the bottom; the choices in
 * between scroll, so opening "More" or the date list never pushes the amount off screen.
 *
 * An amount typed but not saved is never lost by accident: switching tabs, Cancel, swiping
 * the screen down or the Android back button first asks "Save this entry?" (YES / NO).
 */
export function AddScreen() {
  const t = useT();
  // Debt detail's "Log a payment" opens this on Debt with that debt picked.
  const params = useLocalSearchParams<{ kind?: string; account?: string; date?: string }>();
  const startKind = KINDS.some((k) => k.value === params.kind) ? (params.kind as Kind) : 'expense';
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const uid = session?.user.uid ?? '';
  const categories = useCategories(hid) ?? [];
  const accounts = useAccounts(hid) ?? [];
  const goals = useGoals(hid) ?? [];
  const balanceEntries = useBalanceEntries(hid) ?? [];
  const recurring = useRecurring(hid) ?? [];
  const reminders = useReminderSettings(uid);
  const today = useToday();

  const [kind, setKind] = useState<Kind>(startKind);
  const [direction, setDirection] = useState<EntryType | null>(null);
  const [amount, setAmount] = useState('');
  // The chosen category or account for each kind (none yet = the first choice).
  const [picked, setPicked] = useState<Partial<Record<Kind, string>>>(
    params.account ? { [startKind]: params.account } : {},
  );
  const [repeat, setRepeat] = useState(false);
  // An expense in a bill's category, near its due date, pays that bill (unless unchecked).
  const [paysBill, setPaysBill] = useState(true);
  const [showAll, setShowAll] = useState(false);
  // ?date= starts on that day ("Log for this day" on Activity's calendar); never a day ahead.
  const [date, setDate] = useState<DateKey | null>(
    params.date && isValidDateKey(params.date) && params.date <= today ? params.date : null,
  );
  const [pickingDate, setPickingDate] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState<TextKey | null>(null);

  const amountCents = amountTextToCents(amount);
  const unsaved = amountCents > 0;

  const choices: Choice[] =
    kind === 'expense' || kind === 'income'
      ? categories
          .filter((category) => category.kind === kind)
          .map((category) => ({ id: category.id, label: category.name, quick: category.quick }))
      : [
          ...accounts
            .filter((account) =>
              kind === 'debt' ? isDebtAccount(account) : account.type === 'savings',
            )
            .map((account) => ({
              id: account.id,
              label: account.name,
              quick: true,
              subtitle:
                kind === 'debt'
                  ? t('add.left', {
                      amount: formatMoney(Math.max(0, debtBalance(account, balanceEntries)), {
                        whole: true,
                      }),
                    })
                  : undefined,
            })),
          // Savings goals made before goals had their own savings account: picking one
          // creates that account on save (see createEntryForNewGoalSavings).
          ...(kind === 'savings'
            ? goals
                .filter((goal) => goal.type === 'save' && !goal.accountId)
                .map((goal) => ({ id: `${GOAL_PREFIX}${goal.id}`, label: goal.name, quick: true }))
            : []),
        ];
  const usesCategory = kind === 'expense' || kind === 'income';
  // A category is always picked by hand (Josue's rule); a debt or savings starts on the first.
  const selectedId =
    picked[kind] && choices.some((c) => c.id === picked[kind])
      ? picked[kind]
      : usesCategory
        ? undefined
        : choices[0]?.id;
  const { shown, hasMore } = visibleChoices(choices, selectedId, showAll);
  const directions = DIRECTIONS[kind];
  const type = entryTypeFor(kind, direction);
  const day = date ?? today;
  const myName = session?.household.members[uid]?.name ?? session?.profile.name ?? '';
  const kindLabel = t(KINDS.find((k) => k.value === kind)?.label ?? 'add.expense').toLowerCase();
  const isPayment = type === 'debt_payment';
  const debtAccount = isPayment ? accounts.find((a) => a.id === selectedId) : undefined;
  // A debt with a repeating payment: a payment logged here near its due date counts as that
  // one (so Home doesn't still show it as coming up). Without one, offer "Repeat every month".
  const existingRepeat = debtAccount ? repeatingPayment(recurring, debtAccount.id) : undefined;
  const covers =
    existingRepeat && paymentCoversBill(existingRepeat, day) ? existingRepeat : undefined;
  const bill =
    kind === 'expense' && selectedId
      ? billForPayment(recurring, 'expense', selectedId, day)
      : undefined;
  // Rent, phone, a subscription: an expense can become a monthly bill here, unless it already
  // pays one or that category already has this bill (same name or about the same amount).
  const canRepeatExpense =
    kind === 'expense' &&
    !!selectedId &&
    !bill &&
    !matchingBill(recurring, { categoryId: selectedId, note, amountCents });

  /** What is missing before this can be saved, or null when it is ready. */
  function problem(): TextKey | null {
    if (amountCents <= 0) return AMOUNT_MISSING;
    if (usesCategory && !selectedId) return 'add.pickCategory';
    if (kind === 'debt' && !selectedId) {
      return 'add.addDebtFirst';
    }
    // Only expenses need a note (Josue's rule), so it's clear later what the money went on.
    if (kind === 'expense' && !note.trim()) return NOTE_MISSING;
    return null;
  }

  /** Save the entry. Returns false (and shows why) when something is missing. */
  function write(): boolean {
    const missing = problem();
    if (missing || !session) {
      setError(missing);
      return false;
    }
    const isCategory = usesCategory;
    const base = { type, amountCents, date: day, memberId: uid, note: note.trim() || undefined };
    // Not awaited: Firestore saves it on the phone at once and sends it when online.
    const goal = selectedId?.startsWith(GOAL_PREFIX)
      ? goals.find((g) => `${GOAL_PREFIX}${g.id}` === selectedId)
      : undefined;
    if (goal) {
      createEntryForNewGoalSavings(hid, goal, base).catch(reportWriteError('createEntry'));
    } else if (debtAccount) {
      createPayment(
        hid,
        { ...base, accountId: debtAccount.id },
        {
          covers,
          repeat:
            repeat && !existingRepeat
              ? { name: debtAccount.name, remind: reminders?.bills ?? true, ...repeatFrom(day) }
              : undefined,
        },
      ).catch(reportWriteError('createPayment'));
    } else if (bill && paysBill) {
      createPayment(hid, { ...base, categoryId: selectedId }, { covers: bill }).catch(
        reportWriteError('createPayment'),
      );
    } else if (canRepeatExpense && repeat) {
      // "Repeat every month": the expense is logged and becomes a monthly bill in one go, so
      // nobody types it twice (Josue's rule). Named after the note, which expenses always have.
      const name = billName(note);
      const next = repeatFrom(day);
      createPayment(
        hid,
        { ...base, categoryId: selectedId },
        { repeat: { name, remind: reminders?.bills ?? true, ...next } },
      ).catch(reportWriteError('createPayment'));
      showToast(
        t('cards.addedToBills'),
        t('cards.repeatsNext', { name, date: shortDate(next.nextDate) }),
      );
    } else {
      createEntry(hid, {
        ...base,
        categoryId: isCategory ? selectedId : undefined,
        accountId: isCategory ? undefined : selectedId,
      }).catch(reportWriteError('createEntry'));
    }
    return true;
  }

  /** Clear what was typed for this entry (kind, date and chosen categories stay). */
  function clear() {
    setAmount('');
    setNote('');
    setDirection(null);
    setRepeat(false);
    setPaysBill(true);
    setError(null);
  }

  /** YES / NO before losing a typed amount. `then` runs after saving (YES) or clearing (NO). */
  function askToSave(then: () => void) {
    askYesNo({
      title: t('add.saveEntry'),
      message: t('add.typed', { amount: formatMoney(amountCents), kind: kindLabel }),
      onNo: () => {
        clear();
        then();
      },
      onYes: () => {
        if (!write()) return; // Something is missing: stay so it can be fixed.
        clear();
        then();
      },
    });
  }

  // Cancel, swipe down, Android back: ask first when an amount is typed.
  const allowLeaving = usePreventRemove(unsaved, ({ repeat }) => askToSave(repeat));

  function switchTo(next: Kind) {
    setKind(next);
    setRepeat(false);
    setDirection(null);
    setShowAll(false);
    setPickingDate(false);
    setError(null);
  }

  function changeKind(next: Kind) {
    if (next === kind) return;
    if (unsaved) askToSave(() => switchTo(next));
    else switchTo(next);
  }

  function save() {
    if (!write()) return;
    const paid = debtAccount
      ? {
          id: debtAccount.id,
          amount: String(amountCents),
          repeat: repeat && !existingRepeat ? repeatFrom(day).nextDate : undefined,
        }
      : null;
    clear();
    allowLeaving();
    // A debt payment is a win: show what it did (mockup 20). Anything else just closes.
    if (paid) router.replace({ pathname: '/debts/[id]/paid', params: paid });
    else goBack('/');
  }

  if (!session) return null;

  const emptyText =
    kind === 'debt' ? t('add.noDebts') : kind === 'savings' ? t('add.savingsNoGoal') : null;

  return (
    <Screen
      scroll={false}
      footer={
        <>
          {error ? (
            <AppText color="overInk" align="center" accessibilityLiveRegion="polite">
              {t(error)}
            </AppText>
          ) : null}
          <Button label={isPayment ? t('add.savePayment') : t('common.save')} onPress={save} />
        </>
      }
    >
      <NavHeader
        title={isPayment ? t('entryTypes.debt_payment') : t('add.newEntry')}
        left={{ label: t('common.cancel'), onPress: () => goBack('/') }}
      />
      <GlassSwitch
        options={KINDS.map((option) => ({ ...option, label: t(option.label) }))}
        value={kind}
        onChange={changeKind}
        accessibilityLabel={t('add.entryType')}
      />
      <AppText
        variant="display"
        align="center"
        style={[styles.amount, error === AMOUNT_MISSING && styles.missing]}
        accessibilityLiveRegion="polite"
        adjustsFontSizeToFit
        numberOfLines={1}
      >
        {formatMoney(amountCents)}
      </AppText>

      <ScrollView
        style={styles.middle}
        contentContainerStyle={styles.middleContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {directions ? (
          <View style={styles.row} accessibilityRole="radiogroup">
            {directions.map((option) => (
              <Chip
                key={option.value}
                label={t(option.label)}
                selected={type === option.value}
                onPress={() => setDirection(option.value)}
              />
            ))}
          </View>
        ) : null}

        {usesCategory ? (
          <CategoryField
            hideLabel
            kind={kind}
            categories={categories}
            value={selectedId}
            error={error === 'add.pickCategory'}
            onChange={(id) => {
              setPicked({ ...picked, [kind]: id });
              setError(null);
            }}
          />
        ) : (
          <View style={styles.section}>
            <AppText variant="caption" color="inkMuted">
              {t(kind === 'debt' ? 'add.whichDebt' : 'add.whichSavings')}
            </AppText>
            {choices.length === 0 && emptyText ? (
              <AppText variant="caption" color="inkMuted">
                {emptyText}
              </AppText>
            ) : (
              // Debts get tiles as wide as their name, with what's left on them underneath;
              // all of them show. Savings show a few, then "More".
              <View style={styles.tiles} accessibilityRole="radiogroup">
                {(kind === 'debt' ? choices : shown).map((choice) => (
                  <View key={choice.id} style={styles.tile}>
                    <Chip
                      shape="tile"
                      label={choice.label}
                      subtitle={choice.subtitle}
                      selected={choice.id === selectedId}
                      onPress={() => {
                        setPicked({ ...picked, [kind]: choice.id });
                        setError(null);
                      }}
                    />
                  </View>
                ))}
                {kind !== 'debt' && (hasMore || showAll) ? (
                  <View style={styles.tile}>
                    <Chip
                      shape="tile"
                      label={t(showAll ? 'add.less' : 'add.more')}
                      accessibilityLabel={t(showAll ? 'add.showFewer' : 'add.showAll')}
                      onPress={() => setShowAll(!showAll)}
                    />
                  </View>
                ) : null}
              </View>
            )}
          </View>
        )}

        <View style={styles.row}>
          <Chip
            label={dateChipLabel(day, today)}
            accessibilityLabel={t('add.dateLabel', { date: dateChipLabel(day, today) })}
            selected={pickingDate}
            onPress={() => setPickingDate(!pickingDate)}
          />
          {/* Entries always record who logged them (the security rules require it). */}
          <View
            style={styles.byPill}
            accessible
            accessibilityLabel={t('add.loggedBy', { name: myName })}
          >
            <AppText variant="label">{t('add.by', { name: myName })}</AppText>
          </View>
        </View>
        {pickingDate ? (
          <DayPicker
            label={t('add.date')}
            value={day}
            today={today}
            days={DAYS_BACK}
            direction="back"
            onChange={(value) => {
              setDate(value);
              setPickingDate(false);
            }}
          />
        ) : null}
        <TextField
          label={t('add.note')}
          hideLabel
          placeholder={t(kind === 'expense' ? 'add.noteExpense' : 'add.noteOptional')}
          value={note}
          error={error === NOTE_MISSING}
          maxLength={120}
          returnKeyType="done"
          onChangeText={(text) => {
            setNote(text);
            setError(null);
          }}
        />
        {isPayment && debtAccount ? (
          existingRepeat ? (
            <AppText variant="caption" color="inkMuted">
              {covers
                ? t('add.countsAs', { date: shortDate(covers.nextDate) })
                : t('add.repeats', { date: shortDate(existingRepeat.nextDate) })}
            </AppText>
          ) : (
            <View style={styles.repeat}>
              <CheckRow
                title={t('add.repeatMonthly')}
                subtitle={t(reminders?.bills === false ? 'add.nextOn' : 'add.remindOn', {
                  date: shortDate(repeatFrom(day).nextDate),
                })}
                checked={repeat}
                onToggle={() => setRepeat(!repeat)}
                checkboxSide="right"
              />
            </View>
          )
        ) : null}
        {canRepeatExpense ? (
          <View style={styles.repeat}>
            <CheckRow
              title={t('add.repeatMonthly')}
              subtitle={t(
                reminders?.bills === false ? 'add.addsToBills' : 'add.addsToBillsRemind',
                {
                  date: shortDate(repeatFrom(day).nextDate),
                },
              )}
              checked={repeat}
              onToggle={() => setRepeat(!repeat)}
              checkboxSide="right"
            />
          </View>
        ) : null}
        {bill ? (
          <View style={styles.repeat}>
            <CheckRow
              title={t('add.paysBill', { name: bill.name })}
              subtitle={t('add.paysBillDue', { date: shortDate(bill.nextDate) })}
              checked={paysBill}
              onToggle={() => setPaysBill(!paysBill)}
              checkboxSide="right"
            />
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.pad}>
        <AmountPad
          value={amount}
          onChange={(value) => {
            setAmount(value);
            setError(null);
          }}
        />
      </View>
    </Screen>
  );
}

// Each message outlines its own field in red, so the eye goes straight to what's missing.
const AMOUNT_MISSING: TextKey = 'add.amountMissing';
const NOTE_MISSING: TextKey = 'add.noteMissing';

const styles = StyleSheet.create({
  missing: {
    borderWidth: sizes.errorBorder,
    borderColor: colors.overBar,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
  },
  // Never shrinks: the typed amount must always be visible.
  amount: { fontSize: 52, lineHeight: 60, marginVertical: space.xs, flexShrink: 0 },
  middle: { flex: 1 },
  middleContent: { gap: space.md, paddingBottom: space.sm },
  section: { gap: space.sm },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  // Short names still get a comfortable tile; long ones get as much room as they need.
  tile: { minWidth: 72, maxWidth: '100%' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  pad: { flexShrink: 0 },
  repeat: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  byPill: {
    minHeight: 32,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: colors.track,
    justifyContent: 'center',
  },
});
