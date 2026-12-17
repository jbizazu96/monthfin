import { router, usePreventRemove } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import {
  AmountPad,
  AppText,
  Button,
  Chip,
  DayPicker,
  NavHeader,
  Screen,
  SegmentedControl,
  TextField,
} from '@/components';
import {
  createEntry,
  createEntryForNewGoalSavings,
  reportWriteError,
  useAccounts,
  useCategories,
  useGoals,
} from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import { amountTextToCents, formatMoney, isDebtAccount } from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { colors, radius, space } from '@/theme';
import type { DateKey, EntryType } from '@/types';

import {
  chipRows,
  dateChipLabel,
  entryTypeFor,
  visibleChoices,
  type Choice,
  type Kind,
} from './logic';

const KINDS: { value: Kind; label: string }[] = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
  { value: 'debt', label: 'Debt' },
  { value: 'savings', label: 'Savings' },
];

/** Debt and Savings go both ways; the first option is the usual one. */
const DIRECTIONS: Partial<Record<Kind, { value: EntryType; label: string }[]>> = {
  debt: [
    { value: 'debt_payment', label: 'Payment' },
    { value: 'new_debt', label: 'Borrowed more' },
  ],
  savings: [
    { value: 'savings_deposit', label: 'Put in' },
    { value: 'savings_withdrawal', label: 'Took out' },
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
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const uid = session?.user.uid ?? '';
  const categories = useCategories(hid) ?? [];
  const accounts = useAccounts(hid) ?? [];
  const goals = useGoals(hid) ?? [];
  const today = useToday();

  const [kind, setKind] = useState<Kind>('expense');
  const [direction, setDirection] = useState<EntryType | null>(null);
  const [amount, setAmount] = useState('');
  // The chosen category or account for each kind (none yet = the first choice).
  const [picked, setPicked] = useState<Partial<Record<Kind, string>>>({});
  const [showAll, setShowAll] = useState(false);
  const [date, setDate] = useState<DateKey | null>(null);
  const [pickingDate, setPickingDate] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
            .map((account) => ({ id: account.id, label: account.name, quick: true })),
          // Savings goals made before goals had their own savings account: picking one
          // creates that account on save (see createEntryForNewGoalSavings).
          ...(kind === 'savings'
            ? goals
                .filter((goal) => goal.type === 'save' && !goal.accountId)
                .map((goal) => ({ id: `${GOAL_PREFIX}${goal.id}`, label: goal.name, quick: true }))
            : []),
        ];
  const selectedId =
    picked[kind] && choices.some((c) => c.id === picked[kind]) ? picked[kind] : choices[0]?.id;
  const { shown, hasMore } = visibleChoices(choices, selectedId, showAll);
  const directions = DIRECTIONS[kind];
  const type = entryTypeFor(kind, direction);
  const day = date ?? today;
  const myName = session?.household.members[uid]?.name ?? session?.profile.name ?? '';
  const kindLabel = KINDS.find((k) => k.value === kind)?.label.toLowerCase() ?? 'entry';

  /** What is missing before this can be saved, or null when it is ready. */
  function problem(): string | null {
    if (amountCents <= 0) return 'Type an amount first.';
    if ((kind === 'expense' || kind === 'income') && !selectedId) return 'Pick a category.';
    if (kind === 'debt' && !selectedId) {
      return 'Add a debt first (Profile → Debts), then log payments here.';
    }
    return null;
  }

  /** Save the entry. Returns false (and shows why) when something is missing. */
  function write(): boolean {
    const missing = problem();
    if (missing || !session) {
      setError(missing);
      return false;
    }
    const isCategory = kind === 'expense' || kind === 'income';
    const base = { type, amountCents, date: day, memberId: uid, note: note?.trim() || undefined };
    // Not awaited: Firestore saves it on the phone at once and sends it when online.
    const goal = selectedId?.startsWith(GOAL_PREFIX)
      ? goals.find((g) => `${GOAL_PREFIX}${g.id}` === selectedId)
      : undefined;
    if (goal) {
      createEntryForNewGoalSavings(hid, goal, base).catch(reportWriteError('createEntry'));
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
    setNote(null);
    setDirection(null);
    setError(null);
  }

  /** YES / NO before losing a typed amount. `then` runs after saving (YES) or clearing (NO). */
  function askToSave(then: () => void) {
    Alert.alert(
      'Save this entry?',
      `You typed ${formatMoney(amountCents)} for this ${kindLabel}. Do you want to save it?`,
      [
        {
          text: 'NO',
          style: 'destructive',
          onPress: () => {
            clear();
            then();
          },
        },
        {
          text: 'YES',
          onPress: () => {
            if (!write()) return; // Something is missing: stay so it can be fixed.
            clear();
            then();
          },
        },
      ],
      { cancelable: false },
    );
  }

  // Cancel, swipe down, Android back: ask first when an amount is typed.
  const allowLeaving = usePreventRemove(unsaved, ({ repeat }) => askToSave(repeat));

  function switchTo(next: Kind) {
    setKind(next);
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
    clear();
    allowLeaving();
    router.back();
  }

  if (!session) return null;

  const emptyText =
    kind === 'debt'
      ? 'No debts yet. You can add them in Profile.'
      : kind === 'savings'
        ? 'Saved to your savings. Add a savings goal to track it.'
        : null;

  return (
    <Screen
      scroll={false}
      footer={
        <>
          {error ? (
            <AppText color="amberInk" align="center" accessibilityLiveRegion="polite">
              {error}
            </AppText>
          ) : null}
          <Button label="Save" onPress={save} />
        </>
      }
    >
      <NavHeader title="New entry" left={{ label: 'Cancel', onPress: () => router.back() }} />
      <SegmentedControl
        options={KINDS}
        value={kind}
        onChange={changeKind}
        accessibilityLabel="Entry type"
      />
      <AppText
        variant="display"
        align="center"
        style={styles.amount}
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
                label={option.label}
                selected={type === option.value}
                onPress={() => setDirection(option.value)}
              />
            ))}
          </View>
        ) : null}

        <View style={styles.section}>
          <AppText variant="caption" color="inkMuted">
            {kind === 'expense' || kind === 'income'
              ? 'Category'
              : kind === 'debt'
                ? 'Which debt'
                : 'Which savings'}
          </AppText>
          {choices.length === 0 && emptyText ? (
            <AppText variant="caption" color="inkMuted">
              {emptyText}
            </AppText>
          ) : (
            chipRows(shown, hasMore || showAll).map((row, index) => (
              <View key={index} style={styles.grid} accessibilityRole="radiogroup">
                {row.map((cell, slot) => (
                  <View key={slot} style={styles.cell}>
                    {cell === 'more' ? (
                      <Chip
                        shape="tile"
                        label={showAll ? 'Less' : 'More'}
                        accessibilityLabel={showAll ? 'Show fewer' : 'Show all'}
                        onPress={() => setShowAll(!showAll)}
                      />
                    ) : cell ? (
                      <Chip
                        shape="tile"
                        label={cell.label}
                        selected={cell.id === selectedId}
                        onPress={() => {
                          setPicked({ ...picked, [kind]: cell.id });
                          setError(null);
                        }}
                      />
                    ) : null}
                  </View>
                ))}
              </View>
            ))
          )}
        </View>

        <View style={styles.row}>
          <Chip
            label={dateChipLabel(day, today)}
            accessibilityLabel={`Date: ${dateChipLabel(day, today)}. Change date`}
            selected={pickingDate}
            onPress={() => setPickingDate(!pickingDate)}
          />
          {/* Entries always record who logged them (the security rules require it). */}
          <View style={styles.byPill} accessible accessibilityLabel={`Logged by ${myName}`}>
            <AppText variant="label">By: {myName}</AppText>
          </View>
          <Chip
            label={note === null ? 'Add note' : 'Note'}
            selected={note !== null}
            onPress={() => setNote(note === null ? '' : null)}
          />
        </View>
        {pickingDate ? (
          <DayPicker
            label="Date"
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
        {note !== null ? (
          <TextField
            label="Note"
            hideLabel
            placeholder="e.g. Groceries at Costco"
            value={note}
            maxLength={120}
            autoFocus
            returnKeyType="done"
            onChangeText={setNote}
          />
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

const styles = StyleSheet.create({
  // Never shrinks: the typed amount must always be visible.
  amount: { fontSize: 52, lineHeight: 60, marginVertical: space.xs, flexShrink: 0 },
  middle: { flex: 1 },
  middleContent: { gap: space.md, paddingBottom: space.sm },
  section: { gap: space.sm },
  grid: { flexDirection: 'row', gap: space.sm },
  cell: { flex: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  pad: { flexShrink: 0 },
  byPill: {
    minHeight: 32,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: colors.track,
    justifyContent: 'center',
  },
});
