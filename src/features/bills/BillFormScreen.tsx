import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  CheckRow,
  Chip,
  DateField,
  ListRow,
  LoadingScreen,
  MissingBox,
  MoneyInput,
  NavHeader,
  Screen,
  SegmentedControl,
  TextField,
} from '@/components';
import { CategoryField } from '@/features/categories/CategoryField';
import { DebtFields } from '@/features/debts/DebtFields';
import {
  debtSuggestions,
  debtFormFrom,
  DEBT_FORM_ERRORS,
  readDebtForm,
  type DebtFormState,
} from '@/features/debts/debtForm';
import {
  createDebt,
  createRecurring,
  deleteRecurring,
  reportWriteError,
  updateRecurring,
  useAccounts,
  useCategories,
  useRecurring,
  useReminderSettings,
} from '@/lib/firebase';
import { confirmDanger } from '@/lib/dialog';
import { useToday } from '@/lib/hooks/useToday';
import { t } from '@/lib/i18n';
import { askToSave, useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import { isDebtAccount, parseDateKey } from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import type { Cents, DateKey, EntryType, Frequency, RecurringItem } from '@/types';

import { FREQUENCY_LABELS, repeatHint } from './logic';

type Kind = 'bill' | 'income' | 'debt';

const KINDS: { value: Kind; label: string }[] = [
  { value: 'bill', label: 'Bill' },
  { value: 'income', label: 'Income' },
  { value: 'debt', label: 'Debt payment' },
];

const ENTRY_TYPE: Record<Kind, EntryType> = {
  bill: 'expense',
  income: 'income',
  debt: 'debt_payment',
};

const FREQUENCIES: Frequency[] = ['weekly', 'biweekly', 'monthly', 'yearly'];

function kindOf(item: RecurringItem): Kind {
  if (item.template.type === 'income') return 'income';
  if (item.template.type === 'debt_payment') return 'debt';
  return 'bill';
}

/** Mockup 25: add a bill, paycheck or repeating debt payment. With an id: change or stop one. */
export function BillFormScreen() {
  // `kind=debt` opens it on Debt payment (from Debts and savings → Add a debt).
  const { id, kind } = useLocalSearchParams<{ id?: string; kind?: string }>();
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const recurring = useRecurring(hid);
  if (!session) return null;
  if (id && !recurring) return <LoadingScreen />;
  const existing = id ? recurring?.find((r) => r.id === id) : undefined;
  if (id && !existing) {
    return (
      <Screen>
        <NavHeader left={{ label: 'Back', onPress: () => router.back() }} />
        <AppText color="inkMuted">This bill isn’t here anymore.</AppText>
      </Screen>
    );
  }
  const startKind: Kind = kind === 'debt' || kind === 'income' ? kind : 'bill';
  return <BillForm hid={hid} uid={session.user.uid} existing={existing} startKind={startKind} />;
}

function BillForm({
  hid,
  uid,
  existing,
  startKind,
}: {
  hid: string;
  uid: string;
  existing?: RecurringItem;
  startKind: Kind;
}) {
  const today = useToday();
  const categories = useCategories(hid) ?? [];
  const accounts = useAccounts(hid) ?? [];
  const reminders = useReminderSettings(uid);

  const [kind, setKind] = useState<Kind>(existing ? kindOf(existing) : startKind);
  const [name, setName] = useState(existing?.name ?? '');
  const [amount, setAmount] = useState<Cents | null>(existing?.template.amountCents ?? null);
  const [frequency, setFrequency] = useState<Frequency>(existing?.frequency ?? 'monthly');
  const [nextDate, setNextDate] = useState<DateKey | null>(existing?.nextDate ?? null);
  const [picked, setPicked] = useState<string | undefined>(
    existing?.template.categoryId ?? existing?.template.accountId,
  );
  const [remind, setRemind] = useState(existing?.remind ?? reminders?.bills ?? true);
  const [error, setError] = useState<string | null>(null);
  // Adding a debt payment means adding the debt itself, like in onboarding.
  const [debtForm, setDebtForm] = useState<DebtFormState>(debtFormFrom());
  const newDebt = kind === 'debt' && !existing;

  const choices =
    kind === 'debt'
      ? accounts.filter(isDebtAccount).map((a) => ({ id: a.id, label: a.name }))
      : categories
          .filter((c) => c.kind === (kind === 'income' ? 'income' : 'expense'))
          .map((c) => ({ id: c.id, label: c.name }));
  const chosen = choices.find((c) => c.id === picked)?.id;
  const debtName = kind === 'debt' ? choices.find((c) => c.id === chosen)?.label : undefined;

  /** Show what's missing; always false, so callers can `return fail(...)`. */
  function fail(message: string): false {
    setError(message);
    return false;
  }

  function writeNewDebt(): boolean {
    const result = readDebtForm(debtForm);
    if ('error' in result) return fail(result.error);
    if (result.debt.minPaymentCents <= 0) return fail(t(DEBT_FORM_ERRORS.payment));
    const { nextDue, ...debt } = result.debt;
    // Not awaited: saved on the phone at once and sent when online.
    createDebt(hid, { ...debt, nextDate: nextDue }, { uid, today, remind }).catch(
      reportWriteError('createDebt'),
    );
    return true;
  }

  /** Save what's on the form (no navigation). False, with the reason shown, if incomplete. */
  function write(): boolean {
    if (newDebt) return writeNewDebt();
    const finalName = name.trim() || debtName || '';
    if (!finalName) return fail('Give it a name.');
    if (!amount || amount <= 0) return fail('Type the amount.');
    if (!nextDate) return fail('Pick when it’s due next.');
    if (!chosen) return fail(kind === 'debt' ? 'Pick the debt.' : 'Pick a category.');
    const input = {
      name: finalName,
      template: {
        type: ENTRY_TYPE[kind],
        amountCents: amount,
        memberId: existing?.template.memberId ?? uid,
        categoryId: kind === 'debt' ? undefined : chosen,
        accountId: kind === 'debt' ? chosen : undefined,
      },
      frequency,
      dueDay: frequency === 'monthly' ? parseDateKey(nextDate).getDate() : undefined,
      nextDate,
      remind,
      // Paychecks: the app asks for the real amount on payday.
      estimate: kind === 'income' ? true : undefined,
    };
    // Not awaited: saved on the phone at once and sent when online.
    if (existing) {
      updateRecurring(hid, existing.id, input).catch(reportWriteError('updateRecurring'));
    } else {
      createRecurring(hid, input).catch(reportWriteError('createRecurring'));
    }
    return true;
  }

  // Anything typed or changed since the form opened asks YES / NO before leaving.
  const fields = { name, amount, frequency, nextDate, picked, remind, debtForm };
  const [initial] = useState(fields);
  const dirty = JSON.stringify(fields) !== JSON.stringify(initial);
  const allowLeaving = useUnsavedChanges(dirty, write);

  /** Bill, Income and Debt payment each start empty: nothing typed carries over. */
  function changeKind(next: Kind) {
    if (next === kind) return;
    const switchTo = () => {
      setName(initial.name);
      setAmount(initial.amount);
      setFrequency(initial.frequency);
      setNextDate(initial.nextDate);
      setPicked(initial.picked);
      setRemind(initial.remind);
      setDebtForm(initial.debtForm);
      setError(null);
      setKind(next);
    };
    if (dirty) {
      const what = KINDS.find((k) => k.value === kind)?.label.toLowerCase() ?? 'item';
      askToSave(write, switchTo, {
        title: 'Save this first?',
        message: `You started a ${what}. Do you want to save it before switching?`,
      });
    } else {
      switchTo();
    }
  }

  function save() {
    if (!write()) return;
    allowLeaving();
    router.back();
  }

  function confirmDelete() {
    if (!existing) return;
    confirmDanger({
      title: `Stop “${existing.name}”?`,
      message: 'It won’t show in bills or send reminders anymore. Payments already logged stay.',
      confirmLabel: 'Stop it',
      onConfirm: () => {
        deleteRecurring(hid, existing.id).catch(reportWriteError('deleteRecurring'));
        allowLeaving();
        router.back();
      },
    });
  }

  const remindTitle =
    kind === 'income' ? 'Ask me on payday' : `Remind ${reminders?.billDaysBefore ?? 2} days before`;

  return (
    <Screen
      footer={
        <>
          {error ? (
            <AppText color="overInk" align="center" accessibilityLiveRegion="polite">
              {error}
            </AppText>
          ) : null}
          <Button label={newDebt ? 'Add debt' : 'Save'} onPress={save} />
        </>
      }
    >
      <NavHeader
        title={existing ? 'Edit recurring item' : 'New recurring item'}
        left={{ label: 'Cancel', onPress: () => router.back() }}
      />
      {/* Editing keeps its type: a bill doesn't turn into a paycheck. */}
      {existing ? null : (
        <SegmentedControl
          options={KINDS}
          value={kind}
          onChange={changeKind}
          accessibilityLabel="What repeats"
        />
      )}
      {newDebt ? (
        <>
          <View style={styles.chips}>
            {debtSuggestions().map((suggestion) => (
              <Chip
                key={suggestion.name}
                label={suggestion.name}
                selected={debtForm.name === suggestion.name}
                onPress={() => {
                  setDebtForm({ ...debtFormFrom(suggestion), nextDue: debtForm.nextDue });
                  setError(null);
                }}
              />
            ))}
          </View>
          <DebtFields
            form={debtForm}
            error={error}
            onChange={(form) => {
              setDebtForm(form);
              setError(null);
            }}
            today={today}
          />
        </>
      ) : (
        <>
          <TextField
            label="Name"
            placeholder={
              kind === 'income'
                ? 'e.g. Paycheck'
                : kind === 'debt'
                  ? 'e.g. Car loan'
                  : 'e.g. Car insurance'
            }
            value={name}
            error={error === 'Give it a name.'}
            maxLength={60}
            onChangeText={(text) => {
              setName(text);
              setError(null);
            }}
          />
          <View style={styles.field}>
            <AppText variant="label" color="inkMuted">
              {kind === 'income' ? 'About how much' : 'Amount'}
            </AppText>
            <MoneyInput
              size="field"
              placeholder={14800}
              cents={amount}
              error={error === 'Type the amount.'}
              onChange={(cents) => {
                setAmount(cents);
                setError(null);
              }}
              accessibilityLabel="Amount"
            />
          </View>
          <View style={styles.field}>
            <AppText variant="label" color="inkMuted">
              How often
            </AppText>
            <View style={styles.chips} accessibilityRole="radiogroup">
              {FREQUENCIES.map((f) => (
                <Chip
                  key={f}
                  label={FREQUENCY_LABELS[f]}
                  selected={frequency === f}
                  onPress={() => setFrequency(f)}
                />
              ))}
            </View>
          </View>
          <DateField
            label="Next due"
            value={nextDate}
            error={error === 'Pick when it’s due next.'}
            min={existing ? undefined : today}
            hint={nextDate ? repeatHint(frequency, nextDate) : undefined}
            onChange={(date) => {
              setNextDate(date);
              setError(null);
            }}
          />
          {kind === 'debt' ? (
            <View style={styles.field}>
              <AppText variant="label" color="inkMuted">
                Which debt
              </AppText>
              {existing ? (
                <Card flush>
                  <ListRow title={debtName ?? 'Debt'} subtitle="This payment goes to this debt." />
                </Card>
              ) : choices.length === 0 ? (
                <AppText variant="caption" color="inkMuted">
                  No debts yet.
                </AppText>
              ) : (
                <MissingBox missing={error === 'Pick the debt.'}>
                  <View style={styles.chips} accessibilityRole="radiogroup">
                    {choices.map((choice) => (
                      <Chip
                        key={choice.id}
                        label={choice.label}
                        selected={choice.id === chosen}
                        onPress={() => {
                          setPicked(choice.id);
                          setError(null);
                        }}
                      />
                    ))}
                  </View>
                </MissingBox>
              )}
            </View>
          ) : (
            <CategoryField
              kind={kind === 'income' ? 'income' : 'expense'}
              categories={categories}
              value={chosen}
              error={error === 'Pick a category.'}
              onChange={(id) => {
                setPicked(id);
                setError(null);
              }}
            />
          )}
        </>
      )}
      <Card flush>
        <CheckRow
          title={remindTitle}
          checked={remind}
          onToggle={() => setRemind(!remind)}
          checkboxSide="right"
        />
      </Card>
      {existing ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Stop ${existing.name}`}
          onPress={confirmDelete}
          style={({ pressed }) => [styles.delete, pressed && styles.deletePressed]}
        >
          <AppText variant="bodyStrong" color="amberInk">
            Stop this {kind === 'income' ? 'income' : kind === 'debt' ? 'payment' : 'bill'}
          </AppText>
        </Pressable>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  delete: {
    minHeight: sizes.buttonHeight,
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deletePressed: { backgroundColor: colors.amberWash },
});
