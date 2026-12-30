import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { AlertTriangle, CalendarClock, Pencil, PiggyBank, Plus, Target } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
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
  MonthPicker,
  NavHeader,
  ProgressBar,
  RowIcon,
  Screen,
} from '@/components';
import { askYesNo, showDialog, showNotice } from '@/lib/dialog';
import {
  createEntry,
  createEntryForNewGoalSavings,
  reportWriteError,
  setGoalDate,
  setGoalMonthly,
  setGoalStart,
  setGoalTarget,
  useAccounts,
  useBalanceEntries,
  useGoals,
  useRecurring,
} from '@/lib/firebase';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { useToday } from '@/lib/hooks/useToday';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import {
  addMonthsToKey,
  formatMoney,
  monthInText,
  savingsBalance,
  toMonthKey,
  progressPercent,
} from '@/lib/money';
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
import {
  afterAddLine,
  depositChoices,
  fallsShort,
  GOAL_MAX_MONTHS,
  goalNeed,
  monthlyChange,
  monthNet,
  monthProgress,
  replanChoices,
} from './logic';
import { t, useT } from '@/lib/i18n';

/** Goals whose "this month's amount is in" popup was shown, per month, while the app is open. */
const coveredShown = new Set<string>();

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
  const [pickingMonth, setPickingMonth] = useState(false);
  const [pickingStart, setPickingStart] = useState(false);
  const [typingMonthly, setTypingMonthly] = useState(false);
  const [typingTarget, setTypingTarget] = useState(false);
  const [date, setDate] = useState<DateKey | null>(null);
  const [addError, setAddError] = useState(false);
  // Changes to the goal, kept until Save (Josue's rule): the amount saved (and whether money
  // was taken out) and the "by when" month. Add only adds money.
  const [draft, setDraft] = useState<{
    savedCents?: Cents;
    takenOut?: boolean;
    targetDate?: MonthKey;
    startMonth?: MonthKey;
    /** The goal amount, changed from Your plan → Goal. */
    targetCents?: Cents;
    /** A choice made on the "Your plan needs a change" card, even if the month stays. */
    replanned?: boolean;
  }>({});
  // Counts up again each time the page comes into view.
  const [visits, setVisits] = useState(0);
  useFocusEffect(useCallback(() => setVisits((v) => v + 1), []));

  const currentMonth = toMonthKey(new Date());
  const account = accounts.find((a) => a.id === goal.accountId);
  const saved = account ? savingsBalance(account, entries) : 0;
  const net = monthNet(account?.id, entries, currentMonth, account?.openedOn);
  // What the page shows: the goal with the changes not saved yet.
  const liveSaved = draft.savedCents ?? saved;
  const liveMonth = draft.targetDate ?? goal.targetDate;
  const liveStartMonth = draft.startMonth ?? goal.startMonth;
  const liveTarget = draft.targetCents ?? goal.targetCents;
  const liveGoal = {
    ...goal,
    targetCents: liveTarget,
    targetDate: liveMonth,
    startMonth: liveStartMonth,
  };
  const targetChanged = liveTarget !== goal.targetCents;
  const startChanged = liveStartMonth !== goal.startMonth;
  // The start month shows (and can change) only while saving hasn't started yet.
  const startsLater = liveStartMonth !== undefined && liveStartMonth > currentMonth;
  const savedChanged = draft.savedCents !== undefined && draft.savedCents !== saved;
  const monthChanged = liveMonth !== goal.targetDate;
  const changed =
    savedChanged || monthChanged || startChanged || targetChanged || draft.replanned === true;
  /** This month's share with a new saved amount: money taken out counts against this month. */
  const progressWith = (total: Cents, takenOut: boolean, g = liveGoal) =>
    monthProgress(g, total, takenOut ? net + (total - saved) : net, currentMonth);
  // One number for the whole page (Josue's rule): this month's amount, set from what was saved
  // when the month started, over this month through the goal's month. The chip, the plan, the
  // suggestion and "After this" use it.
  const progress = progressWith(liveSaved, draft.takenOut === true);
  const start = liveSaved - progress.addedCents;
  const need = goalNeed(liveGoal, start, currentMonth);
  const reached = liveSaved >= liveTarget;
  // This month's amount already in: nothing is suggested, the person types what they add.
  const covered = progress.covered;
  const suggested = reached || covered ? 0 : progress.leftCents;
  const amount = picked ?? suggested;
  const choices = suggested > 0 ? depositChoices(suggested) : [];
  // The plan saved on the goal no longer reaches it by its month (a short month, money taken
  // out): offer to keep the month (more a month) or the monthly amount (more months).
  const planned = goal.monthlyCents;
  const behind =
    !changed &&
    !reached &&
    planned !== undefined &&
    planned > 0 &&
    fallsShort(need.monthlyCents, planned);
  const behindWays = behind ? replanChoices(goal, start, planned, currentMonth) : null;

  // Opening a goal whose month is covered says so once a month (Josue's request).
  useEffect(() => {
    const key = `${goal.id}|${currentMonth}`;
    if (!progress.covered || draft.savedCents !== undefined || coveredShown.has(key)) return;
    coveredShown.add(key);
    showNotice({
      tone: 'info',
      title: t('goals.coveredTitle', { month: monthInText(currentMonth, 'MMMM') }),
      message: t('goals.coveredBody', {
        added: formatMoney(progress.addedCents, { whole: true }),
        amount: formatMoney(progress.dueCents, { whole: true }),
        name: goal.name,
      }),
    });
  }, [
    goal.id,
    goal.name,
    currentMonth,
    progress.covered,
    progress.dueCents,
    progress.addedCents,
    draft.savedCents,
  ]);
  const isOther = !choices.includes(amount);
  const day = date ?? today;
  const amountText = formatMoney(amount, { whole: amount % 100 === 0 });
  const left = Math.max(0, liveTarget - liveSaved);
  const share = Math.min(1, liveSaved / Math.max(liveTarget, 1));
  const percent = progressPercent(share);
  const money = (cents: Cents) => formatMoney(cents, { whole: true });
  const month = (m: MonthKey) => monthInText(m, 'MMM yyyy');

  /** Put the money in (no navigation). */
  function writeDeposit(): boolean {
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

  /**
   * Save the changes: the amount saved (a withdrawal back into this month's money left when
   * money was taken out, else a correction that leaves the budget alone; Josue's choice), the
   * month, and the monthly amount the page showed, so other pages match.
   */
  function writeDraft(): boolean {
    if (!changed) return false;
    if (savedChanged && account && draft.savedCents !== undefined) {
      const difference = draft.savedCents - saved;
      const base = { date: today, memberId: uid, accountId: account.id };
      const entry =
        difference < 0 && draft.takenOut
          ? { ...base, type: 'savings_withdrawal' as const, amountCents: -difference }
          : {
              ...base,
              type: 'adjustment' as const,
              amountCents: difference,
              note: t('goals.adjustNote'),
            };
      createEntry(hid, entry).catch(reportWriteError('createEntry'));
    }
    if (targetChanged) {
      setGoalTarget(hid, goal.id, liveTarget).catch(reportWriteError('setGoalTarget'));
    }
    if (startChanged && liveStartMonth) {
      setGoalStart(hid, goal.id, liveStartMonth).catch(reportWriteError('setGoalStart'));
    }
    if (monthChanged) {
      setGoalDate(hid, goal.id, liveMonth).catch(reportWriteError('setGoalDate'));
    }
    setGoalMonthly(hid, goal.id, need.monthlyCents).catch(reportWriteError('setGoalMonthly'));
    return true;
  }

  // Leaving with changes asks first: the plan changes, else the amount picked to add.
  const allowLeaving = useUnsavedChanges(
    changed || picked !== null || date !== null,
    changed ? writeDraft : writeDeposit,
    changed
      ? { title: t('goals.saveChanges'), message: t('goals.saveChangesBody', { name: goal.name }) }
      : {
          title: t('goals.addThisMoney'),
          message: t('goals.addThisMoneyBody', { amount: formatMoney(amount), name: goal.name }),
        },
  );

  function save() {
    if (!changed) {
      showNotice({ title: t('goals.nothingToSave') });
      return;
    }
    writeDraft();
    allowLeaving();
    router.back();
  }

  function add() {
    if (amount <= 0) {
      setAddError(true);
      return;
    }
    const finish = (base: Cents) => {
      writeDeposit();
      allowLeaving();
      if (base < liveTarget && base + amount >= liveTarget) {
        router.replace({ pathname: '/goals/[id]/reached', params: { id: goal.id } });
      } else {
        router.back();
      }
    };
    if (!changed) {
      finish(saved);
      return;
    }
    askYesNo({
      title: t('goals.saveChangesToo'),
      message: t('goals.saveChangesTooBody', { name: goal.name }),
      onYes: () => {
        writeDraft();
        finish(liveSaved);
      },
      onNo: () => finish(saved),
    });
  }

  /**
   * "Edit amount": the whole amount saved, up or down. Below what's really saved, it asks
   * whether money was taken out or the number is only being fixed. Then the plan is asked about:
   * keep the month or keep the monthly amount. All of it waits for Save.
   */
  function changeSaved(newTotal: Cents) {
    setEditing(false);
    if (!account || newTotal === liveSaved) return;
    const replan = (takenOut: boolean) => askAboutPlan(newTotal, newTotal < liveSaved, takenOut);
    if (newTotal >= saved) {
      replan(false);
      return;
    }
    showDialog({
      title: t('goals.tookOutTitle', { amount: formatMoney(saved - newTotal) }),
      message: t('goals.tookOutBody', { name: goal.name }),
      tone: 'question',
      choice: true,
      confirm: { label: t('goals.tookOutYes'), onPress: () => replan(true) },
      cancel: { label: t('goals.tookOutNo'), onPress: () => replan(false) },
    });
  }

  /** After the saved amount changes: keep the month (new monthly amount) or the monthly amount. */
  function askAboutPlan(newTotal: Cents, down: boolean, takenOut: boolean) {
    const keep = (targetDate: MonthKey) => setDraft({ savedCents: newTotal, takenOut, targetDate });
    const newStart = newTotal - progressWith(newTotal, takenOut).addedCents;
    const ways = replanChoices(liveGoal, newStart, need.monthlyCents, currentMonth);
    if (!ways) {
      keep(liveMonth);
      return;
    }
    const words = { goal: goal.name, saved: money(newTotal), target: money(liveTarget) };
    const monthly = money(ways.keepDate.monthlyCents);
    const keepDate = {
      label: down
        ? t('goals.keepDate', { month: month(liveMonth), amount: monthly })
        : t('goals.saveLess', { amount: monthly }),
      onPress: () => keep(liveMonth),
    };
    const keepMonthly = {
      label: down
        ? t('goals.keepMonthly', {
            amount: money(need.monthlyCents),
            month: month(ways.keepMonthly.month),
          })
        : t('goals.finishSooner', { month: month(ways.keepMonthly.month) }),
      onPress: () => keep(ways.keepMonthly.month),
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

  /**
   * Goal amount typed (Josue's request: $5,000 becomes $10,000 under the same goal): keep the
   * month (a new monthly amount) or keep the monthly amount (a new month), then waits for Save.
   */
  function changeTarget(typed: Cents) {
    setTypingTarget(false);
    if (typed === liveTarget) return;
    if (typed <= liveSaved) {
      showNotice({ title: t('goals.targetTooLow', { saved: money(liveSaved) }) });
      return;
    }
    const keep = (targetDate: MonthKey) =>
      setDraft((d) => ({ ...d, targetCents: typed, targetDate }));
    const nextGoal = { ...liveGoal, targetCents: typed };
    const ways = replanChoices(nextGoal, start, need.monthlyCents, currentMonth);
    const nextNeed = goalNeed(nextGoal, start, currentMonth).monthlyCents;
    const words = {
      name: goal.name,
      target: money(typed),
      before: money(liveTarget),
      month: month(liveMonth),
      amount: money(nextNeed),
    };
    // Keeping the monthly amount would take more than 10 years: only the month can stay.
    if (!ways || ways.keepMonthly.month > addMonthsToKey(currentMonth, GOAL_MAX_MONTHS)) {
      showDialog({
        title: t('goals.targetTitle', words),
        message: t('goals.targetBody', words),
        tone: 'question',
        confirm: { label: t('goals.changeIt'), onPress: () => keep(liveMonth) },
        cancel: { label: t('common.cancel') },
        dismissible: true,
      });
      return;
    }
    const up = typed > liveTarget;
    const keepDate = {
      label: up
        ? t('goals.keepDate', { month: month(liveMonth), amount: money(nextNeed) })
        : t('goals.saveLess', { amount: money(nextNeed) }),
      onPress: () => keep(liveMonth),
    };
    const keepMonthly = {
      label: up
        ? t('goals.keepMonthly', {
            amount: money(need.monthlyCents),
            month: month(ways.keepMonthly.month),
          })
        : t('goals.finishSooner', { month: month(ways.keepMonthly.month) }),
      onPress: () => keep(ways.keepMonthly.month),
    };
    showDialog({
      title: t('goals.targetTitle', words),
      message: t('goals.targetChoose', words),
      tone: 'question',
      choice: true,
      // Going up, keeping the month comes first; going down, finishing sooner.
      confirm: up ? keepDate : keepMonthly,
      cancel: up ? keepMonthly : keepDate,
    });
  }

  /** "By when" picked: says what it does to the monthly amount, then waits for Save. */
  function changeMonth(chosen: MonthKey) {
    setPickingMonth(false);
    if (chosen === liveMonth) return;
    if (liveStartMonth && chosen < liveStartMonth) {
      showNotice({ title: t('goals.startAfterEnd') });
      return;
    }
    const nextNeed = goalNeed(
      { ...liveGoal, targetDate: chosen },
      start,
      currentMonth,
    ).monthlyCents;
    showDialog({
      title: t('goals.byWhenTitle', { month: month(chosen) }),
      message: t('goals.byWhenBody', {
        target: money(liveTarget),
        month: month(chosen),
        amount: money(nextNeed),
        before: money(need.monthlyCents),
      }),
      tone: 'question',
      confirm: {
        label: t('goals.changeIt'),
        onPress: () => setDraft((d) => ({ ...d, targetDate: chosen })),
      },
      cancel: { label: t('common.cancel') },
      dismissible: true,
    });
  }

  /** "Start saving" picked: says what it does to the monthly amount, then waits for Save. */
  function changeStart(chosen: MonthKey) {
    setPickingStart(false);
    if (chosen === liveStartMonth) return;
    if (chosen > liveMonth) {
      showNotice({ title: t('goals.startAfterEnd') });
      return;
    }
    const nextNeed = goalNeed({ ...liveGoal, startMonth: chosen }, start, currentMonth);
    showDialog({
      title: t('goals.startTitle', { month: month(chosen) }),
      message: t('goals.startBody', {
        target: money(liveTarget),
        month: month(chosen),
        by: month(liveMonth),
        amount: money(nextNeed.monthlyCents),
        before: money(need.monthlyCents),
      }),
      tone: 'question',
      confirm: {
        label: t('goals.changeIt'),
        onPress: () => setDraft((d) => ({ ...d, startMonth: chosen })),
      },
      cancel: { label: t('common.cancel') },
      dismissible: true,
    });
  }

  /** "Save each month" typed: moves "By when" (evened out, Josue's choice), then waits for Save. */
  function changeMonthly(typed: Cents) {
    setTypingMonthly(false);
    const change = monthlyChange(liveGoal, start, typed, currentMonth);
    if (!change) return;
    if (change.months > GOAL_MAX_MONTHS) {
      showNotice({ title: t('goals.tooLong') });
      return;
    }
    if (change.month === liveMonth) {
      showNotice({ title: t('goals.noChange') });
      return;
    }
    showDialog({
      title: t('goals.monthlyTitle', { amount: money(typed) }),
      message: t('goals.monthlyBody', {
        target: money(liveTarget),
        month: month(change.month),
        before: month(liveMonth),
        monthly: money(change.monthlyCents),
        months: t('goals.monthsCount', { count: change.months }),
      }),
      tone: 'question',
      confirm: {
        label: t('goals.changeIt'),
        onPress: () => setDraft((d) => ({ ...d, targetDate: change.month })),
      },
      cancel: { label: t('common.cancel') },
      dismissible: true,
    });
  }

  return (
    <Screen
      floatFooter
      backdrop={<WashBackdrop color={colors.mintWash} />}
      footer={
        // Save writes the changes to the goal; Add only adds money (Josue's rule).
        <View style={styles.buttons}>
          <Button variant="secondary" label={t('common.save')} onPress={save} style={styles.flex} />
          <Button
            label={amount > 0 ? t('goals.addAmount', { amount: amountText }) : t('common.add')}
            onPress={add}
            style={styles.flex}
          />
        </View>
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
            <GoalRing share={share} size={72} track={colors.evergreen700}>
              <View style={styles.ringIcon}>
                <GoalIcon goal={goal} />
              </View>
            </GoalRing>
            <View style={styles.flex}>
              <AppText variant="label" color="onGreenMuted">
                {savedChanged
                  ? `${t('goals.savedSoFar')} · ${t('goals.changed')}`
                  : t('goals.savedSoFar')}
              </AppText>
              <CountUpMoney
                key={`${visits}-${liveSaved}`}
                cents={liveSaved}
                whole
                color="white"
                variant="display"
              />
              <AppText color="onGreenMuted">
                {t('goals.ofTarget', {
                  amount: formatMoney(liveTarget, { whole: true }),
                  percent,
                })}
              </AppText>
            </View>
          </View>
          <ProgressBar value={share} tone="harvest" onGreen />
          <View style={styles.chip}>
            <AppText variant="label" color="evergreen">
              {reached
                ? t('goals.reached')
                : covered
                  ? t('goals.monthIn', {
                      month: monthInText(currentMonth, 'MMMM'),
                      amount: money(progress.dueCents),
                    })
                  : progress.notStarted && liveStartMonth
                    ? t('goals.startsIn', {
                        month: month(liveStartMonth),
                        amount: money(need.monthlyCents),
                      })
                    : progress.addedCents > 0
                      ? t('goals.partAdded', {
                          added: money(progress.addedCents),
                          amount: money(progress.dueCents),
                          month: monthInText(currentMonth, 'MMMM'),
                        })
                      : t('goals.needChip', {
                          amount: money(need.monthlyCents),
                          month: month(liveMonth),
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

      {behind && behindWays ? (
        <Rise order={1}>
          <Card style={styles.behind}>
            <View style={styles.behindHead}>
              <RowIcon icon={AlertTriangle} tint="amber" />
              <AppText variant="bodyStrong" style={styles.flex}>
                {t('goals.behindTitle')}
              </AppText>
            </View>
            <AppText color="ink">
              {t('goals.behindBody', {
                planned: money(planned ?? 0),
                target: money(liveTarget),
                month: month(goal.targetDate),
                amount: money(need.monthlyCents),
              })}
            </AppText>
            <Button
              variant="secondary"
              label={t('goals.keepDate', {
                month: month(goal.targetDate),
                amount: money(behindWays.keepDate.monthlyCents),
              })}
              onPress={() => setDraft((d) => ({ ...d, replanned: true }))}
            />
            <Button
              variant="secondary"
              label={t('goals.keepMonthly', {
                amount: money(planned ?? 0),
                month: month(behindWays.keepMonthly.month),
              })}
              onPress={() =>
                setDraft((d) => ({
                  ...d,
                  replanned: true,
                  targetDate: behindWays.keepMonthly.month,
                }))
              }
            />
          </Card>
        </Rise>
      ) : null}

      <Rise order={1}>
        <AppText variant="h2" accessibilityRole="header">
          {t('goals.yourPlan')}
        </AppText>
        <Card flush style={styles.section}>
          <ListRow
            left={<RowIcon icon={Target} tint="green" />}
            title={t('goals.planGoal')}
            subtitle={targetChanged ? t('goals.changed') : undefined}
            showChevron
            onPress={() => setTypingTarget(true)}
            value={formatMoney(liveTarget, { whole: true })}
          />
          {startsLater && liveStartMonth ? (
            <ListRow
              divider
              left={<RowIcon icon={CalendarClock} tint="teal" />}
              title={t('goals.planStart')}
              subtitle={startChanged ? t('goals.changed') : undefined}
              showChevron
              onPress={() => setPickingStart(true)}
              value={month(liveStartMonth)}
            />
          ) : null}
          <ListRow
            divider
            left={<RowIcon icon={CalendarClock} tint="blue" />}
            title={t('goals.planByWhen')}
            subtitle={monthChanged ? t('goals.changed') : undefined}
            showChevron
            onPress={() => setPickingMonth(true)}
            value={t('goals.byWhenLeft', {
              month: month(liveMonth),
              count: need.monthsLeft,
            })}
          />
          <ListRow
            divider
            left={<RowIcon icon={Plus} tint="amber" />}
            title={t('goals.monthlyPlan')}
            subtitle={
              monthChanged || targetChanged || draft.replanned ? t('goals.changed') : undefined
            }
            showChevron
            onPress={() => setTypingMonthly(true)}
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
            accessibilityLabel={
              amount > 0 ? `${amountText}. ${t('goals.tapToChange')}` : t('goals.typeAmount')
            }
            onPress={() => {
              setAddError(false);
              setTyping(amount > 0 ? 'change' : 'other');
            }}
            style={[styles.amount, addError && amount <= 0 && styles.amountMissing]}
          >
            {amount > 0 ? (
              <Money cents={amount} whole={amount % 100 === 0} variant="display" />
            ) : (
              <AppText variant="h1" color="inkMuted">
                {t('goals.typeAmount')}
              </AppText>
            )}
            {amount > 0 ? (
              <View style={styles.tapPill}>
                <Pencil size={14} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
                <AppText variant="label" color="evergreen">
                  {t('goals.tapToChange')}
                </AppText>
              </View>
            ) : null}
          </Pressable>
          {addError && amount <= 0 ? (
            <AppText variant="caption" color="overInk">
              {t('goals.typeAmountError')}
            </AppText>
          ) : null}
          {choices.length > 0 ? (
            <View
              style={large ? styles.choicesWrap : styles.choices}
              accessibilityRole="radiogroup"
            >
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
          ) : null}
          <View style={styles.afterRow}>
            <AppText color="inkMuted" style={styles.flex}>
              {t('goals.afterThis')}
            </AppText>
            <AppText variant="bodyStrong">
              {t('goals.amountOf', {
                done: formatMoney(Math.min(liveSaved + amount, liveTarget), { whole: true }),
                target: formatMoney(liveTarget, { whole: true }),
              })}
            </AppText>
          </View>
          <ProgressBar
            value={share}
            preview={Math.max(
              0,
              Math.min(1, (liveSaved + amount) / Math.max(liveTarget, 1)) - share,
            )}
          />
          <AppText variant="caption" color="inkMuted">
            {afterAddLine(liveGoal, progress, liveSaved + amount, amount, currentMonth)}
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

      <MonthPicker
        visible={pickingMonth}
        title={t('goals.planByWhen')}
        value={liveMonth}
        min={startsLater && liveStartMonth ? liveStartMonth : addMonthsToKey(currentMonth, 1)}
        max={addMonthsToKey(currentMonth, GOAL_MAX_MONTHS)}
        onPick={changeMonth}
        onClose={() => setPickingMonth(false)}
      />
      <MonthPicker
        visible={pickingStart}
        title={t('goals.planStart')}
        value={liveStartMonth ?? currentMonth}
        min={currentMonth}
        max={liveMonth}
        onPick={changeStart}
        onClose={() => setPickingStart(false)}
      />
      <AmountSheet
        visible={typingTarget}
        title={t('goals.targetSheet')}
        hint={t('goals.targetHint', { name: goal.name })}
        startCents={liveTarget}
        onCancel={() => setTypingTarget(false)}
        onSave={changeTarget}
      />
      <AmountSheet
        visible={typingMonthly}
        title={t('goals.monthlySheet')}
        onCancel={() => setTypingMonthly(false)}
        onSave={changeMonthly}
      />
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
          setAddError(false);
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
  buttons: { flexDirection: 'row', gap: space.sm },
  addGroup: { gap: space.md },
  amount: {
    alignItems: 'center',
    gap: space.xs,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    borderWidth: sizes.errorBorder,
    borderColor: 'transparent',
  },
  amountMissing: { borderColor: colors.overBar },
  behind: { gap: space.md, backgroundColor: colors.amberWash, borderColor: colors.amberWash },
  behindHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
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
