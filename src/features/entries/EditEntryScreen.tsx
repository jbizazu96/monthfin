import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import {
  CalendarDays,
  Info,
  NotebookPen,
  Pencil,
  Tag,
  Trash2,
  User,
  type LucideIcon,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AmountSheet,
  AppText,
  Button,
  Card,
  CategoryIcon,
  DateField,
  MissingBox,
  NavHeader,
  OptionField,
  RowIcon,
  type RowIconTint,
  Screen,
  TextField,
} from '@/components';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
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
import { categoryColors, colors, radius, sizes, space } from '@/theme';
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
  carry_over: 'entryTypes.carry_over',
};

/** The faint color behind the top follows the kind, like Quick add's. */
const WASH: Record<EntryType, string> = {
  expense: colors.amberWash,
  income: colors.mintWash,
  debt_payment: categoryColors.blue.bg,
  new_debt: categoryColors.blue.bg,
  savings_deposit: categoryColors.teal.bg,
  savings_withdrawal: categoryColors.teal.bg,
  adjustment: colors.mintWash,
  carry_over: categoryColors.teal.bg,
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
  const [date, setDate] = useState<DateKey>(entry.date);
  const [note, setNote] = useState(entry.note ?? '');
  const [error, setError] = useState<string | null>(null);

  const usesCategory = entry.type === 'expense' || entry.type === 'income';
  // Money carried over has no category or account, and stays on its month's 1st.
  const isCarry = entry.type === 'carry_over';
  const usesAccount = !usesCategory && entry.type !== 'adjustment' && !isCarry;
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
  const noteRequired = needsNote(
    entry.type,
    categories.find((c) => c.id === categoryId),
  );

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
    if (noteRequired && !note.trim()) {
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
  const category = categories.find((c) => c.id === categoryId);
  const account = accounts.find((a) => a.id === accountId);
  const amountMissing = error === t('components.typeAmount');

  return (
    <Screen
      backdrop={<WashBackdrop color={WASH[entry.type]} />}
      floatFooter
      footer={
        <>
          {error ? (
            <AppText color="overInk" align="center" accessibilityLiveRegion="polite">
              {error}
            </AppText>
          ) : null}
          <Button label={t('common.save')} onPress={save} />
        </>
      }
    >
      <NavHeader
        title={t('entries.edit')}
        left={{ label: t('common.cancel'), onPress: () => router.back() }}
      />

      <Rise order={0}>
        <Card tone="green" style={styles.hero}>
          <HeroGradient />
          <View style={styles.heroTop}>
            <CategoryIcon
              size="large"
              type={entry.type}
              icon={category?.icon}
              name={usesCategory ? category?.name : account?.name}
              accountType={account?.type}
            />
            <View style={styles.flex}>
              <AppText variant="bodyStrong" color="white" accessibilityRole="header">
                {usesCategory
                  ? (category?.name ?? chosenName)
                  : usesAccount
                    ? chosenName
                    : t(TYPE_NAMES[entry.type])}
              </AppText>
              <AppText variant="caption" color="onGreenMuted">
                {isCarry
                  ? t('carry.intoMonth', { month: monthInText(entry.month, 'MMMM') })
                  : t(TYPE_NAMES[entry.type])}
              </AppText>
            </View>
          </View>
          <MissingBox missing={amountMissing}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('entries.amountLabel', { amount: formatMoney(amountCents) })}
              onPress={() => setShowPad(true)}
              style={({ pressed }) => pressed && styles.pressed}
            >
              <AppText variant="caption" color="onGreenMuted">
                {t('entries.amountTitle')}
              </AppText>
              <AppText variant="display" color="white" adjustsFontSizeToFit numberOfLines={1}>
                {formatMoney(amountCents)}
              </AppText>
            </Pressable>
          </MissingBox>
          <View style={styles.heroBottom}>
            <Button
              variant="textOnGreen"
              label={t('entries.changeAmount')}
              icon={
                <Pencil
                  size={sizes.iconSmall}
                  color={colors.white}
                  strokeWidth={sizes.iconStroke}
                />
              }
              onPress={() => setShowPad(true)}
            />
          </View>
          <View style={styles.chip}>
            <User size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
            <AppText variant="label" color="evergreen" style={styles.shrink}>
              {added}
            </AppText>
          </View>
        </Card>
      </Rise>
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

      {usesCategory || usesAccount ? (
        <Rise order={1}>
          <Section icon={Tag} tint="purple" title={t('entries.whatFor')}>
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
            ) : (
              <OptionField
                label={t('entries.account')}
                value={accountId ?? null}
                options={choices.map((c) => ({ value: c.id, label: c.label }))}
                placeholder={t('entries.none')}
                onChange={(id) => {
                  setAccountId(id);
                  setError(null);
                }}
              />
            )}
          </Section>
        </Rise>
      ) : null}

      {isCarry ? (
        <Rise order={2}>
          <Card tone="mint" style={styles.carryNote}>
            <Info size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
            <AppText variant="caption" style={styles.flex}>
              {t('carry.editNote', { month: monthInText(entry.month, 'MMMM') })}
            </AppText>
          </Card>
        </Rise>
      ) : (
        <Rise order={2}>
          <Section icon={CalendarDays} tint="blue" title={t('entries.when')}>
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
          </Section>
        </Rise>
      )}

      <Rise order={3}>
        <Section icon={NotebookPen} tint="amber" title={t('entries.noteTitle')}>
          <TextField
            label={t(noteRequired ? 'add.note' : 'add.noteOptional')}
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
        </Section>
      </Rise>

      <Rise order={4}>
        <Button
          variant="dangerText"
          label={t('entries.delete')}
          icon={
            <Trash2 size={sizes.iconSmall} color={colors.overInk} strokeWidth={sizes.iconStroke} />
          }
          onPress={confirmDelete}
        />
      </Rise>
    </Screen>
  );
}

/** A group with a title and a round icon. */
function Section({
  icon,
  tint,
  title,
  children,
}: {
  icon: LucideIcon;
  tint: RowIconTint;
  title: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionTitle}>
        <RowIcon icon={icon} tint={tint} />
        <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
          {title}
        </AppText>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  shrink: { flexShrink: 1 },
  carryNote: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  pressed: { opacity: 0.7 },
  hero: { gap: space.md },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  heroBottom: { flexDirection: 'row' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs + 2,
    borderRadius: radius.pill,
    backgroundColor: colors.mintWash,
  },
  section: { gap: space.md },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
