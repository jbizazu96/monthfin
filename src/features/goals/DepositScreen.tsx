import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { CalendarClock, Pencil, PiggyBank, Plus, Target } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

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
  RowIcon,
  Screen,
} from '@/components';
import { showDialog } from '@/lib/dialog';
import {
  createEntry,
  createEntryForNewGoalSavings,
  reportWriteError,
  setGoalDate,
  setGoalMonthly,
  useAccounts,
  useBalanceEntries,
  useGoals,
  useRecurring,
} from '@/lib/firebase';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { useToday } from '@/lib/hooks/useToday';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import { formatMoney, monthInText, savingsBalance, toMonthKey } from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import type { Account, Cents, DateKey, Entry, Goal, MonthKey, RecurringItem } from '@/types';
import { CountUpMoney } from '@/features/home/CountUpMoney';
import { GoalRing } from '@/features/home/GoalRing';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';

import { confirmDeleteGoal } from './confirmDeleteGoal';
import { GoalIcon } from './GoalIcon';
import { afterAddLine, depositChoices, goalStatus, goalNeed, replanChoices } from './logic';
import { t, useT } from '@/lib/i18n';

/**
 * A savings goal's page (mockup 22, redone at Josue's request): what's saved so far on top with
 * "Edit amount" (the whole amount, up or down), the plan, then "Add money" with quick amounts
 * that follow what's left. Adding records a savings deposit to the goal's account (made now if
 * the goal doesn't have one) and, if that reaches the goal, celebrates (mockup 23).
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
    <GoalPage
      hid={hid}
      uid={uid}
      firstName={session.profile.name}
      myName={session.household.members[uid]?.name ?? session.profile.name}
      goal={goal}
      goals={goals}
      accounts={accounts}
      entries={entries}
      recurring={recurring ?? []}
    />
  );
}

interface PageProps {
  hid: string;
  uid: string;
  firstName: string;
  myName: string;
  goal: Goal;
  goals: Goal[];
  accounts: Account[];
  entries: Entry[];
  recurring: RecurringItem[];
}

function GoalPage({
  hid,
  uid,
  firstName,
  myName,
  goal,
  goals,
  accounts,
  entries,
  recurring,
}: PageProps) {
  useT();
  const large = useLargeText();
  const today = useToday();
  const [picked, setPicked] = useState<Cents | null>(null);
  // The number pad for the amount to add: from the amount shown (Tap to change) or $0 (Other).
  const [typing, setTyping] = useState<'change' | 'other' | null>(null);
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState<DateKey | null>(null);
  // Counts up again each time the page comes into view.
  const [visits, setVisits] = useState(0);
  useFocusEffect(useCallback(() => setVisits((v) => v + 1), []));

  const currentMonth = toMonthKey(new Date());
  const account = accounts.find((a) => a.id === goal.accountId);
  const saved = account ? savingsBalance(account, entries) : 0;
  const status = goalStatus(goal, accounts, entries, recurring, currentMonth);
  // One number for the whole page (Josue's rule): what's needed a month to reach the goal by
  // its month, from what's saved now. The chip, the plan, the suggestion and "After this" use it.
  const need = goalNeed(goal, saved, currentMonth);
  const suggested = need.monthlyCents;
  const amount = picked ?? suggested;
  const choices = depositChoices(suggested);
  const isOther = !choices.includes(amount);
  const after = status.doneCents + amount;
  const day = date ?? today;
  const amountText = formatMoney(amount, { whole: amount % 100 === 0 });
  const left = Math.max(0, goal.targetCents - saved);
  const percent = Math.floor(status.share * 100);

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

  function add() {
    if (!write()) return;
    allowLeaving();
    if (!status.reached && after >= goal.targetCents) {
      router.replace({ pathname: '/goals/[id]/reached', params: { id: goal.id } });
    } else {
      router.back();
    }
  }

  /**
   * "Edit amount": the whole amount saved, up or down. Going down asks whether money was taken
   * out (a withdrawal, back into this month's money left) or the number is only being fixed (a
   * correction that leaves the budget alone; Josue's choice). Going up is always a correction.
   * Then the plan is asked about: keep the month or keep the monthly amount.
   */
  function changeSaved(newTotal: Cents) {
    setEditing(false);
    if (!account || newTotal === saved) return;
    const difference = newTotal - saved;
    const base = { date: today, memberId: uid, accountId: account.id };
    const correct = () =>
      createEntry(hid, {
        ...base,
        type: 'adjustment',
        amountCents: difference,
        note: t('goals.adjustNote'),
      }).catch(reportWriteError('createEntry'));
    const replan = () => askAboutPlan(newTotal, difference < 0);
    if (difference > 0) {
      correct();
      replan();
      return;
    }
    showDialog({
      title: t('goals.tookOutTitle', { amount: formatMoney(-difference) }),
      message: t('goals.tookOutBody', { name: goal.name }),
      tone: 'question',
      choice: true,
      confirm: {
        label: t('goals.tookOutYes'),
        onPress: () => {
          createEntry(hid, {
            ...base,
            type: 'savings_withdrawal',
            amountCents: -difference,
          }).catch(reportWriteError('createEntry'));
          replan();
        },
      },
      cancel: {
        label: t('goals.tookOutNo'),
        onPress: () => {
          correct();
          replan();
        },
      },
    });
  }

  /** After the saved amount changes: keep the month (new monthly amount) or the monthly amount. */
  function askAboutPlan(newTotal: Cents, down: boolean) {
    const ways = replanChoices(goal, newTotal, need.monthlyCents, currentMonth);
    if (!ways) return;
    const words = {
      goal: goal.name,
      saved: formatMoney(newTotal, { whole: true }),
      target: formatMoney(goal.targetCents, { whole: true }),
    };
    const month = (m: MonthKey) => monthInText(m, 'MMM yyyy');
    const monthly = formatMoney(ways.keepDate.monthlyCents, { whole: true });
    const keepDate = {
      label: down
        ? t('goals.keepDate', { month: month(goal.targetDate), amount: monthly })
        : t('goals.saveLess', { amount: monthly }),
      onPress: () =>
        setGoalMonthly(hid, goal.id, ways.keepDate.monthlyCents).catch(
          reportWriteError('setGoalMonthly'),
        ),
    };
    const keepMonthly = {
      label: down
        ? t('goals.keepMonthly', {
            amount: formatMoney(need.monthlyCents, { whole: true }),
            month: month(ways.keepMonthly.month),
          })
        : t('goals.finishSooner', { month: month(ways.keepMonthly.month) }),
      onPress: () => {
        // Keeps the monthly amount as planned, so it doesn't drift with the new pace.
        setGoalMonthly(hid, goal.id, need.monthlyCents).catch(reportWriteError('setGoalMonthly'));
        setGoalDate(hid, goal.id, ways.keepMonthly.month).catch(reportWriteError('setGoalDate'));
      },
    };
    showDialog({
      title: down
        ? t('goals.downTitle', { name: firstName })
        : t('goals.upTitle', { name: firstName }),
      message: down ? t('goals.downBody', words) : t('goals.upBody', words),
      tone: down ? 'warning' : 'info',
      choice: true,
      // Going down, keeping the month comes first; going up, finishing sooner.
      confirm: down ? keepDate : keepMonthly,
      cancel: down ? keepMonthly : keepDate,
    });
  }

  return (
    <Screen
      floatFooter
      backdrop={<WashBackdrop color={colors.mintWash} />}
      footer={
        <Button
          label={amount > 0 ? t('goals.addAmount', { amount: amountText }) : t('common.add')}
          disabled={amount <= 0}
          onPress={add}
        />
      }
    >
      <NavHeader
        title={goal.name}
        left={{ label: t('common.back'), onPress: () => router.back() }}
        right={{
          label: t('components.delete'),
          danger: true,
          accessibilityHint: t('goals.deleteHint'),
          onPress: () =>
            confirmDeleteGoal(hid, goal, { goals, accounts, entries, recurring }, () => {
              allowLeaving();
              goBack('/');
            }),
        }}
      />

      <Rise order={0}>
        <Card tone="green" style={styles.hero}>
          <HeroGradient />
          <View style={styles.heroHead}>
            <GoalRing share={status.share} size={72} track={colors.evergreen700}>
              <View style={styles.ringIcon}>
                <GoalIcon goal={goal} />
              </View>
            </GoalRing>
            <View style={styles.flex}>
              <AppText variant="label" color="onGreenMuted">
                {t('goals.savedSoFar')}
              </AppText>
              <CountUpMoney key={visits} cents={saved} whole color="white" variant="display" />
              <AppText color="onGreenMuted">
                {t('goals.ofTarget', {
                  amount: formatMoney(goal.targetCents, { whole: true }),
                  percent,
                })}
              </AppText>
            </View>
          </View>
          <ProgressBar value={status.share} tone="harvest" onGreen />
          <View style={styles.chip}>
            <AppText variant="label" color="evergreen">
              {saved >= goal.targetCents
                ? t('goals.reached')
                : t('goals.needChip', {
                    amount: formatMoney(need.monthlyCents, { whole: true }),
                    month: monthInText(goal.targetDate, 'MMM yyyy'),
                  })}
            </AppText>
          </View>
          {account ? (
            <Button
              variant="textOnGreen"
              label={t('goals.editAmount')}
              icon={
                <Pencil
                  size={sizes.iconSmall}
                  color={colors.white}
                  strokeWidth={sizes.iconStroke}
                />
              }
              onPress={() => setEditing(true)}
              style={styles.edit}
            />
          ) : null}
        </Card>
      </Rise>

      <Rise order={1}>
        <AppText variant="h2" accessibilityRole="header">
          {t('goals.yourPlan')}
        </AppText>
        <Card flush style={styles.section}>
          <ListRow
            left={<RowIcon icon={Target} tint="green" />}
            title={t('goals.planGoal')}
            value={formatMoney(goal.targetCents, { whole: true })}
          />
          <ListRow
            divider
            left={<RowIcon icon={CalendarClock} tint="blue" />}
            title={t('goals.planByWhen')}
            value={t('goals.byWhenLeft', {
              month: monthInText(goal.targetDate, 'MMM yyyy'),
              count: need.monthsLeft,
            })}
          />
          <ListRow
            divider
            left={<RowIcon icon={Plus} tint="amber" />}
            title={t('goals.monthlyPlan')}
            value={t('goals.monthlyPlanValue', {
              amount: formatMoney(need.monthlyCents, { whole: true }),
            })}
          />
          <ListRow
            divider
            left={<RowIcon icon={PiggyBank} tint="teal" />}
            title={t('goals.leftToSave')}
            value={formatMoney(left, { whole: true })}
          />
          <ListRow
            divider
            title={t('goals.savedIn')}
            value={account?.name ?? t('goals.newSavings', { name: goal.name })}
          />
        </Card>
      </Rise>

      <Rise order={2} style={styles.addGroup}>
        <AppText variant="h2" accessibilityRole="header">
          {t('goals.addMoney')}
        </AppText>
        <Card style={styles.section}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${amountText}. ${t('goals.tapToChange')}`}
            onPress={() => setTyping('change')}
            style={styles.amount}
          >
            <Money cents={amount} whole={amount % 100 === 0} variant="display" />
            <View style={styles.tapPill}>
              <Pencil size={14} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
              <AppText variant="label" color="evergreen">
                {t('goals.tapToChange')}
              </AppText>
            </View>
          </Pressable>
          <View style={large ? styles.choicesWrap : styles.choices} accessibilityRole="radiogroup">
            {choices.map((cents) => (
              <View key={cents} style={large ? styles.choiceWide : styles.choice}>
                <Chip
                  shape="tile"
                  label={formatMoney(cents, { whole: true })}
                  selected={amount === cents}
                  onPress={() => setPicked(cents)}
                />
              </View>
            ))}
            <View style={large ? styles.choiceWide : styles.choice}>
              <Chip
                shape="tile"
                label={t('goals.other')}
                selected={isOther}
                onPress={() => setTyping('other')}
              />
            </View>
          </View>
          <View style={styles.afterRow}>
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
            {afterAddLine(goal, saved + amount, currentMonth)}
          </AppText>
        </Card>
        <DateField label={t('goals.date')} value={day} max={today} onChange={setDate} />
        <Card flush>
          <ListRow title={t('goals.addedBy')} value={myName} />
        </Card>
        <AppText variant="caption" color="inkMuted">
          {t('goals.notSpending')}
        </AppText>
      </Rise>

      {account ? (
        <AmountSheet
          visible={editing}
          title={t('goals.editAmountTitle')}
          hint={t('goals.editAmountHint', { name: goal.name })}
          allowZero
          onCancel={() => setEditing(false)}
          onSave={changeSaved}
        />
      ) : null}
      <AmountSheet
        visible={typing !== null}
        startCents={typing === 'change' ? amount : undefined}
        onCancel={() => setTyping(null)}
        onSave={(cents) => {
          setPicked(cents);
          setTyping(null);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { gap: space.md },
  heroHead: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  ringIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.harvest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    alignSelf: 'flex-start',
    backgroundColor: colors.mintWash,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  edit: { alignSelf: 'flex-start', paddingHorizontal: space.lg },
  section: { marginTop: space.sm, gap: space.md },
  addGroup: { gap: space.md },
  amount: { alignItems: 'center', gap: space.xs, paddingVertical: space.sm },
  tapPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    backgroundColor: colors.mintWash,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    marginTop: space.xs,
  },
  choices: { flexDirection: 'row', gap: space.sm },
  choicesWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  choice: { flex: 1 },
  choiceWide: { width: '47%' },
  afterRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
