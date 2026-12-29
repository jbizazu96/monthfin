import { router, useLocalSearchParams } from 'expo-router';
import { Landmark, Lightbulb, PiggyBank, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  CategoryIcon,
  IconButton,
  LoadingScreen,
  Money,
  MoneyInput,
  NavHeader,
  RowIcon,
  Screen,
} from '@/components';
import { confirmDanger } from '@/lib/dialog';
import {
  archiveCategory,
  createEntry,
  deleteEntry,
  updateEntry,
  reportWriteError,
  saveInterest,
  saveCheckin,
  setGoalDate,
  setGoalMonthly,
  useAccounts,
  useBalanceEntries,
  useBudgets,
  useCategories,
  useCheckins,
  useEntriesInMonth,
  useGoals,
  useMonths,
  useRecurring,
} from '@/lib/firebase';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import { useToday } from '@/lib/hooks/useToday';
import {
  addMonthsToKey,
  balanceWithInterest,
  emptySummary,
  formatMoney,
  formatMonth,
  isDebtAccount,
  isValidMonthKey,
  missingInterest,
  moneyAvailable,
  monthInText,
} from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import type {
  Account,
  Budget,
  Category,
  Cents,
  DateKey,
  Entry,
  MonthKey,
  MonthSummary,
  RecurringItem,
} from '@/types';

import { planForMonth } from '@/features/activity/logic';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { NewCategorySheet } from '@/features/categories/NewCategorySheet';

import {
  behindGoals,
  type BehindGoal,
  carryAfterPlan,
  type CarryPick,
  checkinMonth,
  cleanPlan,
  goalsMonthlyIn,
  PLAN_ROWS_SHOWN,
  planCategories,
  planSuggestions,
  planTotals,
  suggestionButton,
  suggestionText,
} from './logic';
import { CarryCard } from './CarryCard';
import { StepDots } from './StepDots';
import { t, useT } from '@/lib/i18n';

const money = (cents: number) => formatMoney(cents, { whole: true });

/** Mockup 16: next month's plan, copied from this one, with suggestions. Loads, then the form. */
export function PlanScreen() {
  const params = useLocalSearchParams<{ month?: string }>();
  const today = useToday();
  const month = params.month && isValidMonthKey(params.month) ? params.month : checkinMonth(today);
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const budgets = useBudgets(hid);
  const categories = useCategories(hid);
  const months = useMonths(hid);
  const recurring = useRecurring(hid);
  const checkins = useCheckins(hid);
  const goals = useGoals(hid);
  const accounts = useAccounts(hid);
  const balanceEntries = useBalanceEntries(hid);
  // Money already carried into the month being planned (one carry_over entry at most).
  const nextEntries = useEntriesInMonth(hid, addMonthsToKey(month, 1));

  if (!session) return null;
  if (!budgets || !categories || !months || !recurring || !checkins || !nextEntries) {
    return <LoadingScreen />;
  }
  const plannedMonth = addMonthsToKey(month, 1);
  return (
    <PlanForm
      hid={hid}
      uid={session.user.uid}
      month={month}
      budgets={budgets}
      categories={categories}
      months={months}
      recurring={recurring}
      checkedIn={checkins.includes(month)}
      goalCents={goalsMonthlyIn(goals ?? [], accounts ?? [], balanceEntries ?? [], plannedMonth)}
      behind={behindGoals(goals ?? [], accounts ?? [], balanceEntries ?? [], month)}
      monthStillOpen={today.slice(0, 7) === month}
      debts={(accounts ?? []).filter(isDebtAccount)}
      balanceEntries={balanceEntries ?? []}
      carryEntry={nextEntries.find((e) => e.type === 'carry_over')}
      today={today}
    />
  );
}

function PlanForm({
  hid,
  uid,
  month,
  budgets,
  categories,
  months,
  recurring,
  checkedIn,
  goalCents,
  behind,
  monthStillOpen,
  debts,
  balanceEntries,
  carryEntry,
  today,
}: {
  hid: string;
  uid: string;
  month: MonthKey;
  budgets: Budget[];
  categories: Category[];
  months: Record<MonthKey, MonthSummary>;
  recurring: RecurringItem[];
  checkedIn: boolean;
  /** What savings goals plan to put in next month. */
  goalCents: Cents;
  /** Savings goals whose plan no longer reaches them by their month (a short month). */
  behind: BehindGoal[];
  /** The month checked in isn't over yet: "I'll add the rest" is offered. */
  monthStillOpen: boolean;
  /** Debts, to match "left to pay" with what the bank says (optional). */
  debts: Account[];
  balanceEntries: Entry[];
  /** Money already carried into the planned month, if any. */
  carryEntry: Entry | undefined;
  today: DateKey;
}) {
  const plannedMonth = addMonthsToKey(month, 1);
  useT();
  const large = useLargeText();
  const name = monthInText(month, 'MMMM');
  const nextName = monthInText(plannedMonth, 'MMMM');
  const summary = months[month] ?? emptySummary();
  const lastPlan = planForMonth(budgets, month);
  const ownPlan = budgets.find((b) => b.id === plannedMonth)?.plannedCents;

  // Next month's own plan if someone already made one, else a copy of this month's.
  const [initial] = useState<Record<string, Cents | null>>(() => ({ ...(ownPlan ?? lastPlan) }));
  const [plan, setPlan] = useState(initial);
  // The order is fixed when the screen opens, so rows don't jump while typing.
  const [rows] = useState(() => planCategories(categories, initial, summary.byCategory));
  const [showAll, setShowAll] = useState(false);
  // Categories made with "+ Add category" here, shown under the list.
  const [addedIds, setAddedIds] = useState<string[]>([]);
  const [addingCategory, setAddingCategory] = useState(false);
  // Categories removed with the trash button (archived right away), hidden from the list.
  const [removedIds, setRemovedIds] = useState<string[]>([]);

  // How each goal that's behind carries on (Josue's rule: nothing picked for the person; no
  // pick leaves the goal as it is). Written with the plan.
  const [goalPicks, setGoalPicks] = useState<Record<string, GoalPick>>({});
  // What the bank says is left on each debt (Josue's request): optional, empty until typed.
  const [bankSays, setBankSays] = useState<Record<string, Cents | null>>({});
  // Suggestions answered NO: hidden for this check-in, the plan stays as typed (Josue's rule:
  // a suggestion is a choice, so it has a way to say no).
  const [declined, setDeclined] = useState<string[]>([]);
  // Money left this month, carried into the planned one (Josue's request): nothing picked.
  const [carryPick, setCarryPick] = useState<CarryPick>(null);
  const availableCents = moneyAvailable(summary);
  const carryTarget = carryAfterPlan(carryPick, availableCents);
  const carriedCents =
    carryTarget === undefined ? (carryEntry?.amountCents ?? 0) : (carryTarget ?? 0);
  const showCarry = !!carryEntry || availableCents > 0;
  // "Left to pay" in MonthFin, the estimated interest of finished months included.
  const debtRows = debts
    .map((account) => ({ account, cents: balanceWithInterest(account, balanceEntries, today) }))
    .filter((row) => row.cents > 0);
  const bankTyped = Object.values(bankSays).some((cents) => cents !== null);

  // Once saved, leaving (Back to Home closes this screen too) asks nothing.
  const [finished, setFinished] = useState(false);
  const dirty =
    !finished &&
    (JSON.stringify(cleanPlan(plan)) !== JSON.stringify(cleanPlan(initial)) ||
      Object.keys(goalPicks).length > 0 ||
      carryPick !== null ||
      bankTyped);
  // Keeping a goal's month raises what it puts in each month.
  const goalRaise = behind.reduce(
    (sum, row) =>
      goalPicks[row.goal.id] === 'date'
        ? sum + row.keepDateCents - (row.goal.monthlyCents ?? 0)
        : sum,
    0,
  );
  const totals = planTotals({
    plan,
    recurring,
    month: plannedMonth,
    fallbackIncomeCents: summary.incomeCents,
    goalCents: goalCents + goalRaise,
  });
  const suggestions = planSuggestions({
    categories,
    budgets,
    summaries: months,
    month,
    nextPlan: plan,
  }).filter((suggestion) => !declined.includes(suggestion.categoryId));

  /**
   * Save the plan (and the check-in, the first time) and show the Done screen. Not awaited:
   * works offline. Returns false so that YES on "Save the plan?" (from Back or a swipe) lands
   * on Done too, instead of also going back.
   */
  function finish(): boolean {
    // Debts matched to the bank: the difference is saved as a correction (interest or fees the
    // estimate missed), after the month's estimated interest, so nothing counts twice.
    for (const { account, cents } of debtRows) {
      const bank = bankSays[account.id];
      if (bank === null || bank === undefined || bank === cents) continue;
      void saveInterest(hid, uid, account.id, missingInterest(account, balanceEntries, today));
      createEntry(hid, {
        type: 'adjustment',
        amountCents: bank - cents,
        date: today,
        accountId: account.id,
        memberId: uid,
        note: t('debt.bankMatchNote'),
      }).catch(reportWriteError('createEntry'));
    }
    for (const row of behind) {
      const pick = goalPicks[row.goal.id];
      if (pick === 'date') {
        setGoalMonthly(hid, row.goal.id, row.keepDateCents).catch(
          reportWriteError('setGoalMonthly'),
        );
      } else if (pick === 'monthly') {
        setGoalDate(hid, row.goal.id, row.keepMonthlyMonth).catch(reportWriteError('setGoalDate'));
      }
    }
    // Money carried into the planned month: added, changed or taken off, on its 1st.
    if (carryTarget === null && carryEntry) {
      deleteEntry(hid, carryEntry).catch(reportWriteError('deleteEntry'));
    } else if (typeof carryTarget === 'number') {
      if (!carryEntry) {
        createEntry(hid, {
          type: 'carry_over',
          amountCents: carryTarget,
          date: `${plannedMonth}-01`,
          memberId: uid,
        }).catch(reportWriteError('createEntry'));
      } else if (carryEntry.amountCents !== carryTarget) {
        updateEntry(hid, carryEntry, {
          type: 'carry_over',
          amountCents: carryTarget,
          date: carryEntry.date,
          note: carryEntry.note,
        }).catch(reportWriteError('updateEntry'));
      }
    }
    saveCheckin(hid, {
      month: checkedIn ? null : month,
      plannedMonth,
      plannedCents: cleanPlan(plan),
      memberId: uid,
    }).catch(reportWriteError('saveCheckin'));
    setFinished(true);
    // Money kept includes what goes to savings goals (same as "You kept" in the recap).
    router.push({
      pathname: '/checkin/done',
      params: { month, keep: String(Math.max(0, totals.leftCents + totals.goalCents)) },
    });
    return false;
  }
  useUnsavedChanges(dirty, finish, {
    title: t('checkin.saveThePlan', { month: nextName }),
    message: t('checkin.changedAmounts'),
  });

  /** The trash button: asks, then archives the category and takes it out of this plan. */
  function removeCategory(category: Category) {
    confirmDanger({
      title: t('checkin.removeTitle', { name: category.name }),
      message: t('checkin.removeBody', { month: nextName }),
      confirmLabel: t('checkin.removeConfirm'),
      onConfirm: () => {
        archiveCategory(hid, category.id).catch(reportWriteError('archiveCategory'));
        setRemovedIds((ids) => [...ids, category.id]);
        setPlan((current) => {
          const next = { ...current };
          delete next[category.id];
          return next;
        });
      },
    });
  }

  function addCategory(id: string) {
    setAddingCategory(false);
    setRemovedIds((ids) => ids.filter((removed) => removed !== id));
    if (rows.some((c) => c.id === id)) {
      // An existing category with that name: make sure it's on screen.
      setShowAll(true);
    } else if (!addedIds.includes(id)) {
      setAddedIds([...addedIds, id]);
    }
  }

  const intro = ownPlan
    ? t('checkin.planSoFar', { month: nextName })
    : Object.keys(lastPlan).length > 0
      ? t('checkin.copied', { month: formatMonth(month, 'MMMM') })
      : t('checkin.setAmounts');
  const added = addedIds
    .map((id) => categories.find((c) => c.id === id))
    .filter((c): c is Category => c !== undefined);
  const kept = rows.filter((c) => !removedIds.includes(c.id));
  const visible = [...(showAll ? kept : kept.slice(0, PLAN_ROWS_SHOWN)), ...added].filter(
    (c) => !removedIds.includes(c.id),
  );
  // The last spending category stays (a plan needs one); it gets no trash button.
  const canRemove = kept.length + added.length > 1;

  // Money carried in is there to use too, so it counts in what's left over.
  const leftOver = totals.leftCents + carriedCents;
  const over = leftOver < 0;

  return (
    <Screen
      backdrop={<WashBackdrop color={colors.mintWash} />}
      floatFooter
      footer={
        <>
          <StepDots step={2} />
          <Button label={t('checkin.savePlan', { month: nextName })} onPress={finish} />
        </>
      }
    >
      <NavHeader
        title={t('checkin.stepTwo')}
        left={{ label: t('common.back'), onPress: () => router.back() }}
      />
      <Rise order={0}>
        <View style={styles.intro}>
          <AppText variant="h1" accessibilityRole="header">
            {t('checkin.planMonth', { month: nextName })}
          </AppText>
          <AppText color="inkMuted">{intro}</AppText>
        </View>
      </Rise>

      {/* The plan's totals, live while typing: planned spending against what comes in. */}
      <Rise order={1}>
        <Card tone="green" style={styles.hero}>
          <HeroGradient />
          <AppText variant="label" color="onGreenMuted">
            {t('checkin.plannedSpending')}
          </AppText>
          <Money cents={totals.plannedCents} whole color="white" variant="display" />
          {/* What the total is made of, and what comes in, so the numbers add up on screen. */}
          <View style={styles.lines}>
            <HeroLine
              label={t('checkin.planCategories')}
              cents={totals.categoriesCents}
              large={large}
            />
            {totals.debtCents > 0 ? (
              <HeroLine label={t('checkin.planDebt')} cents={totals.debtCents} large={large} />
            ) : null}
            {totals.goalCents > 0 ? (
              <HeroLine label={t('checkin.planGoals')} cents={totals.goalCents} large={large} />
            ) : null}
            <HeroLine label={t('checkin.planIncome')} cents={totals.incomeCents} large={large} />
            {carriedCents > 0 ? (
              <HeroLine
                label={t('carry.planLine', { month: name })}
                cents={carriedCents}
                large={large}
              />
            ) : null}
          </View>
          {totals.incomeCents > 0 || totals.plannedCents > 0 ? (
            <View
              style={styles.bar}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              {over ? (
                <View style={[styles.flex, styles.barOver]} />
              ) : (
                <>
                  <View style={[styles.barPlanned, { flex: totals.plannedCents }]} />
                  <View style={[styles.barLeft, { flex: leftOver }]} />
                </>
              )}
            </View>
          ) : null}
          <View style={[styles.leftRow, large && styles.leftStacked]}>
            <View style={[styles.dot, over ? styles.barOver : styles.barLeft]} />
            <AppText color="onGreenMuted" style={large ? undefined : styles.flex}>
              {over ? t('checkin.moreThanIncome') : t('checkin.leftToSave')}
            </AppText>
            <Money
              cents={Math.abs(leftOver)}
              whole
              color={over ? 'overRed' : 'harvest'}
              variant="money"
            />
          </View>
        </Card>
      </Rise>

      {suggestions.map((suggestion, index) => (
        <Rise key={suggestion.categoryId} order={2 + index}>
          <Card tone="amber" style={styles.tip}>
            <View style={styles.tipIcon}>
              <Lightbulb size={sizes.iconSmall} color={colors.ink} strokeWidth={sizes.iconStroke} />
            </View>
            <View style={styles.tipBody}>
              <AppText>
                {suggestionText(suggestion, name, money, plan[suggestion.categoryId] ?? 0)}
              </AppText>
              <View style={styles.tipButtons}>
                <Button
                  variant="dark"
                  label={suggestionButton(suggestion, money)}
                  accessibilityHint={t('checkin.setsTo', {
                    name: suggestion.name,
                    month: nextName,
                  })}
                  onPress={() =>
                    setPlan((current) => ({
                      ...current,
                      [suggestion.categoryId]: suggestion.toCents,
                    }))
                  }
                  style={styles.tipButton}
                />
                <Button
                  variant="dangerSecondary"
                  label={t('checkin.keepAmount', {
                    amount: money(plan[suggestion.categoryId] ?? 0),
                  })}
                  accessibilityHint={t('checkin.keepHint', { name: suggestion.name })}
                  onPress={() => setDeclined((current) => [...current, suggestion.categoryId])}
                  style={styles.tipButton}
                />
              </View>
            </View>
          </Card>
        </Rise>
      ))}

      {behind.length > 0 ? (
        <Rise order={2 + suggestions.length}>
          <Card style={styles.goals}>
            <View style={styles.goalsHead}>
              <RowIcon icon={PiggyBank} tint="teal" />
              <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
                {t('checkin.planGoals')}
              </AppText>
            </View>
            {behind.map((row, index) => {
              const pick = goalPicks[row.goal.id];
              const choose = (value: GoalPick) =>
                setGoalPicks((current) => ({ ...current, [row.goal.id]: value }));
              const short = row.addedCents < row.dueCents;
              const options: { value: GoalPick; label: string }[] = [
                {
                  value: 'date',
                  label: t('goals.keepDate', {
                    month: monthInText(row.goal.targetDate, 'MMM yyyy'),
                    amount: money(row.keepDateCents),
                  }),
                },
                {
                  value: 'monthly',
                  label: t('goals.keepMonthly', {
                    amount: money(row.goal.monthlyCents ?? 0),
                    month: monthInText(row.keepMonthlyMonth, 'MMM yyyy'),
                  }),
                },
                ...(monthStillOpen && short
                  ? [{ value: 'later' as const, label: t('checkin.goalLater', { month: name }) }]
                  : []),
              ];
              return (
                <View key={row.goal.id} style={[styles.goalRow, index > 0 && styles.divider]}>
                  <AppText>
                    {short
                      ? t('checkin.goalShort', {
                          name: row.goal.name,
                          added: money(row.addedCents),
                          amount: money(row.dueCents),
                          month: name,
                          left: money(row.dueCents - row.addedCents),
                        })
                      : t('checkin.goalBehind', {
                          name: row.goal.name,
                          target: money(row.goal.targetCents),
                          month: monthInText(row.goal.targetDate, 'MMM yyyy'),
                          amount: money(row.keepDateCents),
                        })}
                  </AppText>
                  {options.map((option) => (
                    <Button
                      key={option.value}
                      variant={pick === option.value ? 'primary' : 'secondary'}
                      label={option.label}
                      onPress={() => choose(option.value)}
                    />
                  ))}
                </View>
              );
            })}
          </Card>
        </Rise>
      ) : null}

      {showCarry ? (
        <Rise order={2 + suggestions.length}>
          <CarryCard
            month={name}
            nextMonth={nextName}
            availableCents={availableCents}
            existingCents={carryEntry?.amountCents ?? null}
            monthStillOpen={monthStillOpen}
            pick={carryPick}
            onPick={setCarryPick}
          />
        </Rise>
      ) : null}

      {debtRows.length > 0 ? (
        <Rise order={2 + suggestions.length}>
          <Card style={styles.goals}>
            <View style={styles.goalsHead}>
              <RowIcon icon={Landmark} tint="blue" />
              <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
                {t('checkin.debtsTitle')}
              </AppText>
            </View>
            <AppText color="inkMuted">{t('checkin.debtsBody')}</AppText>
            {debtRows.map(({ account, cents }, index) => {
              const bank = bankSays[account.id] ?? null;
              const difference = bank === null ? 0 : bank - cents;
              return (
                <View
                  key={account.id}
                  style={[
                    styles.debtRow,
                    large && styles.debtRowStacked,
                    index > 0 && styles.divider,
                  ]}
                >
                  <View style={styles.flex}>
                    <AppText variant="bodyStrong">{account.name}</AppText>
                    <AppText variant="caption" color="inkMuted">
                      {t('checkin.debtInApp', { amount: formatMoney(cents) })}
                    </AppText>
                    {difference !== 0 ? (
                      <AppText variant="caption" color="amberInk">
                        {t(difference > 0 ? 'checkin.debtMore' : 'checkin.debtLess', {
                          amount: formatMoney(Math.abs(difference)),
                        })}
                      </AppText>
                    ) : null}
                  </View>
                  <MoneyInput
                    cents={bank}
                    onChange={(value) =>
                      setBankSays((current) => ({ ...current, [account.id]: value }))
                    }
                    accessibilityLabel={t('checkin.debtBankLabel', { name: account.name })}
                  />
                </View>
              );
            })}
          </Card>
        </Rise>
      ) : null}

      <Rise order={3 + suggestions.length}>
        {visible.length === 0 ? (
          <Card>
            <AppText color="inkMuted">{t('checkin.noCategories')}</AppText>
          </Card>
        ) : (
          <Card flush>
            {visible.map((category, index) => {
              const actual = summary.byCategory[category.id] ?? 0;
              const before = lastPlan[category.id] ?? 0;
              const over = before > 0 && actual > before;
              return (
                <View key={category.id} style={[styles.row, index > 0 && styles.divider]}>
                  {large ? null : (
                    <CategoryIcon icon={category.icon} name={category.name} type="expense" />
                  )}
                  <View style={styles.flex}>
                    <AppText variant="bodyStrong" numberOfLines={2}>
                      {category.name}
                    </AppText>
                    <AppText variant="caption" color={over ? 'overInk' : 'inkMuted'}>
                      {t('checkin.actual', {
                        month: formatMonth(month, 'MMMM'),
                        amount: money(actual),
                      })}
                      {over ? t('checkin.planWas', { amount: money(before) }) : ''}
                    </AppText>
                  </View>
                  <MoneyInput
                    cents={plan[category.id] ?? null}
                    onChange={(cents) =>
                      setPlan((current) => ({ ...current, [category.id]: cents }))
                    }
                    accessibilityLabel={t('checkin.planFor', {
                      name: category.name,
                      month: nextName,
                    })}
                  />
                  {canRemove ? (
                    <IconButton
                      icon={
                        <Trash2
                          size={sizes.iconSmall}
                          color={colors.overInk}
                          strokeWidth={sizes.iconStroke}
                        />
                      }
                      accessibilityLabel={t('checkin.removeCategory', { name: category.name })}
                      onPress={() => removeCategory(category)}
                    />
                  ) : null}
                </View>
              );
            })}
            {kept.length > PLAN_ROWS_SHOWN ? (
              <View style={styles.divider}>
                <Button
                  variant="text"
                  label={
                    showAll ? t('checkin.showFewer') : t('checkin.showAll', { count: kept.length })
                  }
                  onPress={() => setShowAll(!showAll)}
                />
              </View>
            ) : null}
          </Card>
        )}
      </Rise>
      <Button
        variant="secondary"
        label={t('checkin.addCategory')}
        onPress={() => setAddingCategory(true)}
      />
      <NewCategorySheet
        visible={addingCategory}
        kind="expense"
        onCancel={() => setAddingCategory(false)}
        onDone={addCategory}
      />
    </Screen>
  );
}

/** One line under the planned spending: a label and its amount (stacked with large text). */
function HeroLine({ label, cents, large }: { label: string; cents: Cents; large: boolean }) {
  return (
    <View style={[styles.line, large && styles.lineStacked]}>
      <AppText color="onGreenMuted" style={large ? undefined : styles.flex}>
        {label}
      </AppText>
      <Money cents={cents} whole color="white" variant="bodyStrong" />
    </View>
  );
}

const styles = StyleSheet.create({
  goals: { gap: space.md },
  goalsHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  goalRow: { gap: space.sm, paddingTop: space.md },
  debtRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingTop: space.md },
  debtRowStacked: { flexDirection: 'column', alignItems: 'stretch' },
  lines: { gap: space.xs },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  lineStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: 0 },
  intro: { gap: space.sm },
  flex: { flex: 1, gap: 2 },
  hero: { gap: space.sm },
  bar: {
    flexDirection: 'row',
    height: 10,
    gap: 2,
    borderRadius: radius.pill,
    overflow: 'hidden',
    backgroundColor: colors.evergreen700,
    marginVertical: space.xs,
  },
  barPlanned: { backgroundColor: colors.onGreenMuted },
  barLeft: { backgroundColor: colors.harvest },
  barOver: { backgroundColor: colors.overRed },
  leftRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  leftStacked: { flexWrap: 'wrap' },
  dot: { width: 10, height: 10, borderRadius: radius.pill },
  tip: { flexDirection: 'row', gap: space.md },
  tipIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.harvest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipBody: { flex: 1, gap: space.md, alignItems: 'flex-start' },
  tipButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tipButton: { minHeight: sizes.touchTarget, paddingHorizontal: space.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
});

/** How a goal that's behind carries on: keep its month, its monthly amount, or add the rest. */
type GoalPick = 'date' | 'monthly' | 'later';
