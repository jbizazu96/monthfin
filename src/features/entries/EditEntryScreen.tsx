import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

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
  useEntriesInMonth,
  useEntry,
  useRecurring,
} from '@/lib/firebase';
import { undoPaidDate } from '@/features/bills/logic';
import { askToSave } from '@/lib/hooks/useUnsavedChanges';
import { confirmDanger } from '@/lib/dialog';
import { useToday } from '@/lib/hooks/useToday';
import { formatDate, formatMoney, isDebtAccount, monthInText, monthOfDateKey } from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import type { Account, Category, DateKey, Entry, EntryType } from '@/types';
import { CategoryField } from '@/features/categories/CategoryField';
import { needsNote } from '@/features/add/logic';
import { t, type TextKey, useT } from '@/lib/i18n';

const TYPE_NAMES: Record<EntryType, TextKey> = {
  expense: 'entryTypes.expense',
  income: 'entryTypes.income',
  debt_payment: 'entryTypes.debt_payment',
  new_debt: 'entries.borrowed',
  savings_deposit: 'entries.putIn',
  savings_withdrawal: 'entries.tookOut',
  adjustment: 'entryTypes.adjustment',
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
        <NavHeader
          title={t('notify.entry')}
          left={{ label: t('common.back'), onPress: () => router.back() }}
        />
        <AppText color="inkMuted">{t('notify.entryDeleted')}</AppText>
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
  const t = useT();
  const today = useToday();
  // A bill this entry is the last payment of goes back to due when the entry is deleted.
  const recurring = useRecurring(hid);
  const monthEntries = useEntriesInMonth(hid, entry.month);
  const [amountCents, setAmountCents] = useState(entry.amountCents);
  const [showPad, setShowPad] = useState(false);
  const [categoryId, setCategoryId] = useState(entry.categoryId);
  const [accountId, setAccountId] = useState(entry.accountId);
  const [picking, setPicking] = useState(false);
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
  const chosenName = choices.find((c) => c.id === chosenId)?.label ?? t('entries.none');

  const changed =
    amountCents !== entry.amountCents ||
    categoryId !== entry.categoryId ||
    accountId !== entry.accountId ||
    date !== entry.date ||
    note.trim() !== (entry.note ?? '').trim();

  /** Save the change. Returns false (and shows why) when something is missing. */
  function write(): boolean {
    if (amountCents <= 0) {
      setError(t('components.typeAmount'));
      return false;
    }
    if (usesCategory && !categoryId) {
      setError(t('add.pickCategory'));
      return false;
    }
    if (
      needsNote(
        entry.type,
        categories.find((c) => c.id === categoryId),
      ) &&
      !note.trim()
    ) {
      setError(t('add.noteMissing'));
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
    askToSave(write, repeat, { message: t('entries.changed') });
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
    confirmDanger({
      title: t('entries.deleteTitle'),
      message: t('entries.deleteBody', {
        amount: formatMoney(entry.amountCents),
        month: monthInText(monthOfDateKey(entry.date), 'MMMM'),
      }),
      onConfirm: () => {
        const bill = recurring?.find((item) => item.id === entry.recurringId);
        const back = bill && monthEntries ? undoPaidDate(bill, entry, monthEntries, today) : null;
        deleteEntry(hid, entry, bill && back ? { id: bill.id, nextDate: back } : undefined).catch(
          reportWriteError('deleteEntry'),
        );
        allowLeaving();
        router.back();
      },
    });
  }

  const who = members[entry.memberId]?.name ?? t('entries.someone');
  const added = entry.createdAt
    ? t('entries.addedAt', { date: formatDate(entry.createdAt, t('dates.dayTime')), name: who })
    : t('entries.addedBy', { name: who });

  return (
    <Screen
      footer={
        <>
          {error ? (
            <AppText color="overInk" align="center" accessibilityLiveRegion="polite">
              {error}
            </AppText>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('entries.delete')}
            onPress={confirmDelete}
            style={({ pressed }) => [styles.delete, pressed && styles.deletePressed]}
          >
            <AppText variant="bodyStrong" color="overInk">
              {t('entries.delete')}
            </AppText>
          </Pressable>
        </>
      }
    >
      <NavHeader
        title={t('entries.edit')}
        left={{ label: t('common.cancel'), onPress: () => router.back() }}
        right={{ label: t('common.save'), onPress: save }}
      />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('entries.amountLabel', { amount: formatMoney(amountCents) })}
        onPress={() => setShowPad(true)}
      >
        <AppText
          variant="display"
          align="center"
          style={[styles.amount, error === t('components.typeAmount') && styles.missing]}
          adjustsFontSizeToFit
          numberOfLines={1}
        >
          {formatMoney(amountCents)}
        </AppText>
        <AppText variant="caption" color="evergreen" align="center">
          {t('entries.tapToChange')}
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
        <ListRow title={t('entries.type')} value={t(TYPE_NAMES[entry.type])} />
        {usesAccount ? (
          <ListRow
            divider
            title={t('entries.account')}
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
                  setAccountId(choice.id);
                  setPicking(false);
                  setError(null);
                }}
              />
            ))}
          </View>
        ) : null}
        <ListRow divider title={t('entries.loggedBy')} value={who} />
      </Card>

      {entry.type === 'expense' || entry.type === 'income' ? (
        <CategoryField
          kind={entry.type}
          categories={categories}
          value={categoryId}
          error={error === t('add.pickCategory')}
          onChange={(id) => {
            setCategoryId(id);
            setError(null);
          }}
        />
      ) : null}
      <DateField
        label={t('add.date')}
        value={date}
        max={today}
        hint={
          monthOfDateKey(date) !== entry.month
            ? t('entries.movesTo', { month: monthInText(monthOfDateKey(date), 'MMMM') })
            : undefined
        }
        onChange={setDate}
      />
      <TextField
        label={t('add.note')}
        placeholder={t('entries.noteExample')}
        value={note}
        error={error === t('add.noteMissing')}
        maxLength={120}
        multiline
        onChangeText={(text) => {
          setNote(text);
          setError(null);
        }}
      />
      <AppText variant="caption" color="inkMuted">
        {added}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  missing: {
    borderWidth: sizes.errorBorder,
    borderColor: colors.overBar,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
  },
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
