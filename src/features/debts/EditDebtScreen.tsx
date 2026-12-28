import { router, useLocalSearchParams } from 'expo-router';
import { CreditCard, Info, Landmark, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, LoadingScreen, NavHeader, Screen } from '@/components';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import {
  deleteDebt,
  reportWriteError,
  updateDebt,
  useAccounts,
  useBalanceEntries,
  useGoals,
  useRecurring,
} from '@/lib/firebase';
import { confirmDanger } from '@/lib/dialog';
import { useToday } from '@/lib/hooks/useToday';
import { t, useT } from '@/lib/i18n';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import { debtBalance, decimalMark, formatMoney } from '@/lib/money';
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
  useT();
  const today = useToday();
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
      return fail(t('debt.lessThanPaid'));
    }
    const { nextDue, balanceCents: _left, ...rest } = result.debt;
    // Not awaited: saved on the phone at once and sent when online.
    updateDebt(hid, account, { ...rest, openingBalanceCents: opening, nextDate: nextDue }, repeat, {
      uid,
      remind: true,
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
      title: t('debt.deleteTitle', { name: account.name }),
      message: t('debt.deleteBody'),
      onConfirm: () => {
        deleteDebt(hid, account.id, recurring, goals).catch(reportWriteError('deleteDebt'));
        allowLeaving();
        // Back past Debt detail, which no longer has a debt to show.
        router.dismissAll();
      },
    });
  }

  const DebtIcon = account.type === 'credit_card' ? CreditCard : Landmark;

  return (
    <Screen
      backdrop={<WashBackdrop color={colors.mintWash} />}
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
        title={t('debt.editTitle')}
        left={{ label: t('common.cancel'), onPress: () => router.back() }}
      />

      <Rise order={0}>
        <Card tone="green" style={styles.hero}>
          <HeroGradient />
          <View style={styles.heroTop}>
            <View style={styles.heroIcon} importantForAccessibility="no-hide-descendants">
              <DebtIcon size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
            </View>
            <View style={styles.flex}>
              <AppText variant="bodyStrong" color="white" accessibilityRole="header">
                {account.name}
              </AppText>
              {account.interestRate ? (
                <AppText variant="caption" color="onGreenMuted">
                  {t('debt.rate', {
                    rate: String(account.interestRate).replace('.', decimalMark()),
                  })}
                </AppText>
              ) : null}
            </View>
          </View>
          <View>
            <AppText variant="caption" color="onGreenMuted">
              {t('debt.leftToPay')}
            </AppText>
            <AppText variant="display" color="white" adjustsFontSizeToFit numberOfLines={1}>
              {formatMoney(left)}
            </AppText>
          </View>
          <AppText variant="caption" color="onGreenMuted">
            {t('debt.editIntro')}
          </AppText>
        </Card>
      </Rise>

      <Rise order={1}>
        <Card style={styles.fields}>
          <DebtFields
            form={form}
            // Too little left to pay is about the "Left to pay" box, so that's the one outlined.
            error={error === t('debt.lessThanPaid') ? t(DEBT_FORM_ERRORS.balance) : error}
            onChange={(next) => {
              setForm(next);
              setError(null);
            }}
            today={today}
            earliest={repeat && repeat.nextDate < today ? repeat.nextDate : today}
          />
        </Card>
      </Rise>

      <Rise order={2}>
        <Card tone="mint" style={styles.note}>
          <Info size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
          <AppText variant="caption" color="inkMuted" style={styles.flex}>
            {t('debt.zeroStops')}
          </AppText>
        </Card>
      </Rise>

      <Rise order={3}>
        <Button
          variant="dangerText"
          label={t('debt.deleteDebt')}
          accessibilityHint={t('debt.deleteName', { name: account.name })}
          icon={
            <Trash2 size={sizes.iconSmall} color={colors.overInk} strokeWidth={sizes.iconStroke} />
          }
          onPress={confirmDelete}
        />
      </Rise>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  hero: { gap: space.md },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  heroIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.harvest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fields: { gap: space.md },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
});
