import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AmountSheet,
  AppText,
  Button,
  Card,
  Chip,
  DateField,
  ListRow,
  LoadingScreen,
  Money,
  NavHeader,
  ProgressBar,
  Screen,
} from '@/components';
import {
  createEntry,
  createEntryForNewGoalSavings,
  reportWriteError,
  setSavingsStart,
  useAccounts,
  useBalanceEntries,
  useGoals,
  useRecurring,
} from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import { formatMoney, toMonthKey } from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { space } from '@/theme';
import type { Account, Cents, DateKey, Entry, Goal, RecurringItem } from '@/types';

import { confirmDeleteGoal } from './confirmDeleteGoal';
import { afterDepositLine, depositChoices, goalStatus, suggestedDeposit } from './logic';
import { t, useT } from '@/lib/i18n';

/**
 * Mockup 22: Add to a goal. Starts with what's planned for this month; quick amounts or
 * "Other" (a number pad popup). Saving records a savings deposit to the goal's account (made
 * now if the goal doesn't have one) and, if that reaches the goal, celebrates (mockup 23).
 */
export function DepositScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const uid = session?.user.uid ?? '';
  const goals = useGoals(hid);
  const accounts = useAccounts(hid);
  const entries = useBalanceEntries(hid);
  const recurring = useRecurring(hid);

  if (!session) return null;
  if (!goals || !accounts || !entries) return <LoadingScreen />;
  const goal = goals.find((g) => g.id === id);
  if (!goal) {
    return (
      <Screen>
        <NavHeader left={{ label: t('common.back'), onPress: () => router.back() }} />
        <AppText color="inkMuted">{t('goals.gone')}</AppText>
      </Screen>
    );
  }

  return (
    <DepositForm
      hid={hid}
      uid={uid}
      myName={session.household.members[uid]?.name ?? session.profile.name}
      goal={goal}
      goals={goals}
      accounts={accounts}
      entries={entries}
      recurring={recurring ?? []}
    />
  );
}

interface FormProps {
  hid: string;
  uid: string;
  myName: string;
  goal: Goal;
  goals: Goal[];
  accounts: Account[];
  entries: Entry[];
  recurring: RecurringItem[];
}

function DepositForm({ hid, uid, myName, goal, goals, accounts, entries, recurring }: FormProps) {
  useT();
  const today = useToday();
  const [picked, setPicked] = useState<Cents | null>(null);
  const [other, setOther] = useState(false);
  // Changing what the goal started with ("Started with" row).
  const [editStart, setEditStart] = useState(false);
  const [date, setDate] = useState<DateKey | null>(null);

  const currentMonth = toMonthKey(new Date());
  const status = goalStatus(goal, accounts, entries, recurring, currentMonth);
  const suggested = suggestedDeposit(status);
  const amount = picked ?? suggested;
  const choices = depositChoices(suggested);
  const isOther = !choices.includes(amount);
  const after = status.doneCents + amount;
  const account = accounts.find((a) => a.id === goal.accountId);
  const day = date ?? today;

  /** Put the money in (no navigation). */
  function write(): boolean {
    if (amount <= 0) return false;
    const entry = {
      type: 'savings_deposit' as const,
      amountCents: amount,
      date: day,
      memberId: uid,
    };
    // Not awaited: saved on the phone at once and sent when online.
    if (account) {
      createEntry(hid, { ...entry, accountId: account.id }).catch(reportWriteError('createEntry'));
    } else {
      createEntryForNewGoalSavings(hid, goal, entry).catch(reportWriteError('createEntry'));
    }
    return true;
  }

  // Picking another amount or date counts as a change: leaving asks YES / NO first.
  const allowLeaving = useUnsavedChanges(picked !== null || date !== null, write, {
    title: t('goals.addThisMoney'),
    message: t('goals.addThisMoneyBody', { amount: formatMoney(amount), name: goal.name }),
  });

  function save() {
    if (!write()) return;
    allowLeaving();
    if (!status.reached && after >= goal.targetCents) {
      router.replace({ pathname: '/goals/[id]/reached', params: { id: goal.id } });
    } else {
      router.back();
    }
  }

  return (
    <Screen
      footer={
        <View style={styles.footer}>
          <Button
            label={
              amount > 0
                ? t('goals.addAmount', {
                    amount: formatMoney(amount, { whole: amount % 100 === 0 }),
                  })
                : t('common.add')
            }
            disabled={amount <= 0}
            onPress={save}
          />
          <Button
            variant="dangerText"
            label={t('goals.deleteGoal')}
            accessibilityHint={t('goals.deleteHint')}
            onPress={() =>
              confirmDeleteGoal(hid, goal, { goals, accounts, entries, recurring }, () => {
                allowLeaving();
                goBack('/');
              })
            }
          />
        </View>
      }
    >
      <NavHeader
        title={t('goals.addTo', { name: goal.name })}
        left={{ label: t('common.cancel'), onPress: () => router.back() }}
      />

      <View style={styles.hero}>
        <Money cents={amount} whole={amount % 100 === 0} variant="display" />
        {amount === suggested && picked === null ? (
          <AppText color="inkMuted">
            {status.thisMonthCents > 0 ? t('goals.stillPlanned') : t('goals.plannedThisMonth')}
          </AppText>
        ) : null}
      </View>

      <View style={styles.choices} accessibilityRole="radiogroup">
        {choices.map((cents) => (
          <View key={cents} style={styles.choice}>
            <Chip
              shape="tile"
              label={formatMoney(cents, { whole: true })}
              selected={amount === cents}
              onPress={() => setPicked(cents)}
            />
          </View>
        ))}
        <View style={styles.choice}>
          <Chip
            shape="tile"
            label={t('goals.other')}
            selected={isOther}
            onPress={() => setOther(true)}
          />
        </View>
      </View>

      <Card style={styles.after}>
        <View style={styles.row}>
          <AppText color="inkMuted" style={styles.flex}>
            {t('goals.afterThis')}
          </AppText>
          <AppText variant="bodyStrong">
            {t('goals.amountOf', {
              done: formatMoney(after, { whole: true }),
              target: formatMoney(goal.targetCents, { whole: true }),
            })}
          </AppText>
        </View>
        <ProgressBar
          value={status.share}
          preview={Math.max(0, Math.min(1, after / Math.max(goal.targetCents, 1)) - status.share)}
        />
        <AppText variant="caption" color="inkMuted">
          {afterDepositLine(goal, after, status.plannedCents, currentMonth)}
        </AppText>
      </Card>

      <Card flush>
        <ListRow
          title={t('goals.savedIn')}
          value={account?.name ?? t('goals.newSavings', { name: goal.name })}
        />
        {account ? (
          <ListRow
            divider
            title={t('goals.startedWith')}
            value={formatMoney(account.openingBalanceCents)}
            onPress={() => setEditStart(true)}
          />
        ) : null}
        <ListRow divider title={t('goals.addedBy')} value={myName} />
      </Card>
      <DateField label={t('goals.date')} value={day} max={today} onChange={setDate} />

      <AppText variant="caption" color="inkMuted">
        {t('goals.notSpending')}
      </AppText>

      {account ? (
        <AmountSheet
          visible={editStart}
          title={t('goals.startedWith')}
          startCents={account.openingBalanceCents}
          hint={t('goals.startedWithSheet')}
          allowZero
          onCancel={() => setEditStart(false)}
          onSave={(cents) => {
            setEditStart(false);
            setSavingsStart(hid, account.id, cents).catch(reportWriteError('setSavingsStart'));
          }}
        />
      ) : null}
      <AmountSheet
        visible={other}
        onCancel={() => setOther(false)}
        onSave={(cents) => {
          setPicked(cents);
          setOther(false);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: { gap: space.xs },
  hero: { alignItems: 'center', gap: space.xs, marginVertical: space.sm },
  choices: { flexDirection: 'row', gap: space.sm },
  choice: { flex: 1 },
  after: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
});
