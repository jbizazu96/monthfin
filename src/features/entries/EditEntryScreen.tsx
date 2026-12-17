import { format } from 'date-fns';
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import {
  AmountSheet,
  AppText,
  Card,
  Chip,
  DateField,
  ListRow,
  NavHeader,
  Screen,
  TextField,
} from '@/components';
import {
  deleteEntry,
  reportWriteError,
  updateEntry,
  useAccounts,
  useCategories,
  useEntry,
} from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import { formatMoney, formatMonth, isDebtAccount, monthOfDateKey } from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import type { Account, Category, DateKey, Entry, EntryType } from '@/types';
import { NewCategorySheet } from '@/features/categories/NewCategorySheet';

const TYPE_NAMES: Record<EntryType, string> = {
  expense: 'Expense',
  income: 'Income',
  debt_payment: 'Debt payment',
  new_debt: 'Borrowed',
  savings_deposit: 'Put in savings',
  savings_withdrawal: 'Took from savings',
  adjustment: 'Adjustment',
};

/** Mockup 27: Edit an entry. Opens from any entry row (Home, Category detail). */
export function EditEntryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const entry = useEntry(hid, id ?? '');
  const categories = useCategories(hid);
  const accounts = useAccounts(hid);

  if (!session || entry === undefined || !categories || !accounts) return <Screen>{null}</Screen>;
  if (entry === null) {
    return (
      <Screen>
        <NavHeader title="Entry" left={{ label: 'Back', onPress: () => router.back() }} />
        <AppText color="inkMuted">This entry was deleted.</AppText>
      </Screen>
    );
  }
  // The form starts from the saved entry; a new key starts it over if it is a different one.
  return (
    <EntryForm
      key={entry.id}
      hid={hid}
      entry={entry}
      categories={categories}
      accounts={accounts}
      members={session.household.members}
    />
  );
}

interface FormProps {
  hid: string;
  entry: Entry;
  categories: Category[];
  accounts: Account[];
  members: Record<string, { name: string }>;
}

function EntryForm({ hid, entry, categories, accounts, members }: FormProps) {
  const today = useToday();
  const [amountCents, setAmountCents] = useState(entry.amountCents);
  const [showPad, setShowPad] = useState(false);
  const [categoryId, setCategoryId] = useState(entry.categoryId);
  const [accountId, setAccountId] = useState(entry.accountId);
  const [picking, setPicking] = useState(false);
  const [addingCategory, setAddingCategory] = useState(false);
  const [date, setDate] = useState<DateKey>(entry.date);
  const [note, setNote] = useState(entry.note ?? '');
  const [error, setError] = useState<string | null>(null);

  const usesCategory = entry.type === 'expense' || entry.type === 'income';
  const usesAccount = !usesCategory && entry.type !== 'adjustment';
  const choices: { id: string; label: string }[] = usesCategory
    ? categories.filter((c) => c.kind === entry.type).map((c) => ({ id: c.id, label: c.name }))
    : accounts
        .filter((a) =>
          entry.type === 'debt_payment' || entry.type === 'new_debt'
            ? isDebtAccount(a)
            : a.type === 'savings',
        )
        .map((a) => ({ id: a.id, label: a.name }));
  const chosenId = usesCategory ? categoryId : accountId;
  const chosenName = choices.find((c) => c.id === chosenId)?.label ?? 'None';

  const changed =
    amountCents !== entry.amountCents ||
    categoryId !== entry.categoryId ||
    accountId !== entry.accountId ||
    date !== entry.date ||
    note.trim() !== (entry.note ?? '').trim();

  /** Save the change. Returns false (and shows why) when something is missing. */
  function write(): boolean {
    if (amountCents <= 0) {
      setError('Type an amount.');
      return false;
    }
    if (usesCategory && !categoryId) {
      setError('Pick a category.');
      return false;
    }
    // Not awaited: saved on the phone at once, sent when online.
    updateEntry(hid, entry, {
      type: entry.type,
      amountCents,
      date,
      categoryId: usesCategory ? categoryId : undefined,
      accountId: usesCategory ? undefined : accountId,
      note: note.trim() || undefined,
    }).catch(reportWriteError('updateEntry'));
    return true;
  }

  const allowLeaving = usePreventRemove(changed, ({ repeat }) => {
    Alert.alert(
      'Save your changes?',
      'You changed this entry. Do you want to save it?',
      [
        { text: 'NO', style: 'destructive', onPress: repeat },
        {
          text: 'YES',
          onPress: () => {
            if (write()) repeat();
          },
        },
      ],
      { cancelable: false },
    );
  });

  function save() {
    if (!changed) {
      router.back();
      return;
    }
    if (!write()) return;
    allowLeaving();
    router.back();
  }

  function confirmDelete() {
    Alert.alert(
      'Delete this entry?',
      `${formatMoney(entry.amountCents)} comes off ${formatMonth(monthOfDateKey(entry.date), 'MMMM')}’s totals. This can’t be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            deleteEntry(hid, entry).catch(reportWriteError('deleteEntry'));
            allowLeaving();
            router.back();
          },
        },
      ],
    );
  }

  const who = members[entry.memberId]?.name ?? 'Someone';
  const added = entry.createdAt
    ? `Added ${format(entry.createdAt, "MMM d 'at' h:mm a")} by ${who}`
    : `Added by ${who}`;

  return (
    <Screen
      footer={
        <>
          {error ? (
            <AppText color="amberInk" align="center" accessibilityLiveRegion="polite">
              {error}
            </AppText>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Delete entry"
            onPress={confirmDelete}
            style={({ pressed }) => [styles.delete, pressed && styles.deletePressed]}
          >
            <AppText variant="bodyStrong" color="amberInk">
              Delete entry
            </AppText>
          </Pressable>
        </>
      }
    >
      <NavHeader
        title="Edit entry"
        left={{ label: 'Cancel', onPress: () => router.back() }}
        right={{ label: 'Save', onPress: save }}
      />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Amount ${formatMoney(amountCents)}. Change amount`}
        onPress={() => setShowPad(true)}
      >
        <AppText
          variant="display"
          align="center"
          style={styles.amount}
          adjustsFontSizeToFit
          numberOfLines={1}
        >
          {formatMoney(amountCents)}
        </AppText>
        <AppText variant="caption" color="evergreen" align="center">
          Tap to change
        </AppText>
      </Pressable>
      {/* The amount changes in its own popup; Save there updates it here, Cancel keeps it. */}
      <AmountSheet
        visible={showPad}
        onCancel={() => setShowPad(false)}
        onSave={(cents) => {
          setAmountCents(cents);
          setShowPad(false);
          setError(null);
        }}
      />

      <Card flush>
        <ListRow title="Type" value={TYPE_NAMES[entry.type]} />
        {usesCategory || usesAccount ? (
          <ListRow
            divider
            title={usesCategory ? 'Category' : 'Account'}
            value={chosenName}
            showChevron
            onPress={() => setPicking(!picking)}
          />
        ) : null}
        {picking ? (
          <View style={styles.choices} accessibilityRole="radiogroup">
            {choices.map((choice) => (
              <Chip
                key={choice.id}
                label={choice.label}
                selected={choice.id === chosenId}
                onPress={() => {
                  if (usesCategory) setCategoryId(choice.id);
                  else setAccountId(choice.id);
                  setPicking(false);
                  setError(null);
                }}
              />
            ))}
            {usesCategory ? (
              <Chip label="+ Add category" onPress={() => setAddingCategory(true)} />
            ) : null}
          </View>
        ) : null}
        <ListRow divider title="Logged by" value={who} />
      </Card>

      {entry.type === 'expense' || entry.type === 'income' ? (
        <NewCategorySheet
          visible={addingCategory}
          kind={entry.type}
          onCancel={() => setAddingCategory(false)}
          onDone={(id) => {
            setCategoryId(id);
            setAddingCategory(false);
            setPicking(false);
            setError(null);
          }}
        />
      ) : null}
      <DateField
        label="Date"
        value={date}
        max={today}
        hint={
          monthOfDateKey(date) !== entry.month
            ? `This moves it to ${formatMonth(monthOfDateKey(date), 'MMMM')}.`
            : undefined
        }
        onChange={setDate}
      />
      <TextField
        label="Note"
        placeholder="e.g. Aldi, weekly groceries"
        value={note}
        maxLength={120}
        multiline
        onChangeText={setNote}
      />
      <AppText variant="caption" color="inkMuted">
        {added}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  amount: { fontSize: 52, lineHeight: 60, marginTop: space.sm },
  choices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingBottom: space.md,
  },
  delete: {
    minHeight: sizes.buttonHeight,
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deletePressed: { backgroundColor: colors.amberWash },
});
