import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { AppText, Button, LoadingScreen, NavHeader, Screen } from '@/components';
import {
  deleteDebt,
  reportWriteError,
  updateDebt,
  useAccounts,
  useBalanceEntries,
  useGoals,
  useRecurring,
  useReminderSettings,
} from '@/lib/firebase';
import { confirmDanger } from '@/lib/dialog';
import { useToday } from '@/lib/hooks/useToday';
import { t } from '@/lib/i18n';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import { debtBalance } from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import type { Account, Entry, Goal, RecurringItem } from '@/types';

import { DebtFields } from './DebtFields';
import {
  DEBT_FORM_ERRORS,
  debtFormForEdit,
  openingForLeft,
  readDebtForm,
  type DebtFormState,
} from './debtForm';
import { monthlyPayment, repeatingPayment } from './logic';

const LESS_THAN_PAID = 'That’s less than the payments logged allow. Check the amount left to pay.';

/**
 * Edit debt (from Debt detail): the same fields as adding one. "Left to pay" is today's
 * balance; changing it moves the starting balance, so payments already logged still count.
 * The monthly payment and due date update its repeating payment too.
 */
export function EditDebtScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const accounts = useAccounts(hid);
  const entries = useBalanceEntries(hid);
  const recurring = useRecurring(hid);
  const goals = useGoals(hid);

  if (!session) return null;
  if (!accounts || !entries || !recurring || !goals) return <LoadingScreen />;
  const account = accounts.find((a) => a.id === id);
  if (!account) return null;
  return (
    <EditDebtForm
      hid={hid}
      uid={session.user.uid}
      account={account}
      entries={entries}
      recurring={recurring}
      goals={goals}
    />
  );
}

interface FormProps {
  hid: string;
  uid: string;
  account: Account;
  entries: Entry[];
  recurring: RecurringItem[];
  goals: Goal[];
}

function EditDebtForm({ hid, uid, account, entries, recurring, goals }: FormProps) {
  const today = useToday();
  const reminders = useReminderSettings(uid);
  const repeat = repeatingPayment(recurring, account.id);
  const left = Math.max(0, debtBalance(account, entries));
  const [form, setForm] = useState<DebtFormState>(() =>
    debtFormForEdit(account, left, monthlyPayment(account, recurring), repeat?.nextDate ?? null),
  );
  const [error, setError] = useState<string | null>(null);

  /** Show what's missing; always false. */
  function fail(message: string): false {
    setError(message);
    return false;
  }

  /** Save the changes (no navigation). False, with the reason shown, if something's wrong. */
  function write(): boolean {
    const result = readDebtForm(form);
    if ('error' in result) return fail(result.error);
    const opening = openingForLeft(
      account.openingBalanceCents,
      debtBalance(account, entries),
      result.debt.balanceCents,
    );
    if (opening === null) {
      return fail(LESS_THAN_PAID);
    }
    const { nextDue, balanceCents: _left, ...rest } = result.debt;
    // Not awaited: saved on the phone at once and sent when online.
    updateDebt(hid, account, { ...rest, openingBalanceCents: opening, nextDate: nextDue }, repeat, {
      uid,
      remind: reminders?.bills ?? true,
    }).catch(reportWriteError('updateDebt'));
    return true;
  }

  const [initial] = useState(() => JSON.stringify(form));
  const allowLeaving = useUnsavedChanges(JSON.stringify(form) !== initial, write);

  function save() {
    if (!write()) return;
    allowLeaving();
    router.back();
  }

  function confirmDelete() {
    confirmDanger({
      title: `Delete “${account.name}”?`,
      message:
        'Its monthly payment and pay-off goal go too. Payments already logged stay in your history.',
      onConfirm: () => {
        deleteDebt(hid, account.id, recurring, goals).catch(reportWriteError('deleteDebt'));
        allowLeaving();
        // Back past Debt detail, which no longer has a debt to show.
        router.dismissAll();
      },
    });
  }

  return (
    <Screen
      footer={
        <>
          {error ? (
            <AppText color="overInk" align="center" accessibilityLiveRegion="polite">
              {error}
            </AppText>
          ) : null}
          <Button label="Save" onPress={save} />
        </>
      }
    >
      <NavHeader title="Edit debt" left={{ label: 'Cancel', onPress: () => router.back() }} />
      <DebtFields
        form={form}
        // Too little left to pay is about the "Left to pay" box, so that's the one outlined.
        error={error === LESS_THAN_PAID ? t(DEBT_FORM_ERRORS.balance) : error}
        onChange={(next) => {
          setForm(next);
          setError(null);
        }}
        today={today}
        earliest={repeat && repeat.nextDate < today ? repeat.nextDate : today}
      />
      <AppText variant="caption" color="inkMuted">
        A monthly payment of $0 stops its bill and reminder.
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Delete ${account.name}`}
        onPress={confirmDelete}
        style={({ pressed }) => [styles.delete, pressed && styles.deletePressed]}
      >
        <AppText variant="bodyStrong" color="amberInk">
          Delete debt
        </AppText>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  delete: {
    minHeight: sizes.buttonHeight,
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: space.sm,
  },
  deletePressed: { backgroundColor: colors.amberWash },
});
