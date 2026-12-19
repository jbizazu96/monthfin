import { router, useLocalSearchParams } from 'expo-router';
import { Lightbulb } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, LoadingScreen, MoneyInput, NavHeader, Screen } from '@/components';
import {
  reportWriteError,
  saveCheckin,
  useAccounts,
  useBalanceEntries,
  useBudgets,
  useCategories,
  useCheckins,
  useGoals,
  useMonths,
  useRecurring,
} from '@/lib/firebase';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import { useToday } from '@/lib/hooks/useToday';
import {
  addMonthsToKey,
  emptySummary,
  formatMoney,
  formatMonth,
  isValidMonthKey,
  monthInText,
} from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { colors, sizes, space } from '@/theme';
import type { Budget, Category, Cents, MonthKey, MonthSummary, RecurringItem } from '@/types';

import { planForMonth } from '@/features/activity/logic';
import { NewCategorySheet } from '@/features/categories/NewCategorySheet';

import {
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

  if (!session) return null;
  if (!budgets || !categories || !months || !recurring || !checkins) return <LoadingScreen />;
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
}) {
  const plannedMonth = addMonthsToKey(month, 1);
  useT();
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

  // Once saved, leaving (Back to Home closes this screen too) asks nothing.
  const [finished, setFinished] = useState(false);
  const dirty = !finished && JSON.stringify(cleanPlan(plan)) !== JSON.stringify(cleanPlan(initial));
  const totals = planTotals({
    plan,
    recurring,
    month: plannedMonth,
    fallbackIncomeCents: summary.incomeCents,
    goalCents,
  });
  const suggestions = planSuggestions({
    categories,
    budgets,
    summaries: months,
    month,
    nextPlan: plan,
  });

  /**
   * Save the plan (and the check-in, the first time) and show the Done screen. Not awaited:
   * works offline. Returns false so that YES on "Save the plan?" (from Back or a swipe) lands
   * on Done too, instead of also going back.
   */
  function finish(): boolean {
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

  function addCategory(id: string) {
    setAddingCategory(false);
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
  const visible = [...(showAll ? rows : rows.slice(0, PLAN_ROWS_SHOWN)), ...added];

  return (
    <Screen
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
      <View style={styles.intro}>
        <AppText variant="h1" accessibilityRole="header">
          {t('checkin.planMonth', { month: nextName })}
        </AppText>
        <AppText color="inkMuted">{intro}</AppText>
      </View>

      {suggestions.map((suggestion) => (
        <Card key={suggestion.categoryId} tone="amber" style={styles.tip}>
          <Lightbulb
            size={sizes.iconSmall}
            color={colors.amberInk}
            strokeWidth={sizes.iconStroke}
          />
          <View style={styles.tipBody}>
            <AppText>
              {suggestionText(suggestion, name, money, plan[suggestion.categoryId] ?? 0)}
            </AppText>
            <Button
              variant="dark"
              label={suggestionButton(suggestion, money)}
              accessibilityHint={t('checkin.setsTo', { name: suggestion.name, month: nextName })}
              onPress={() =>
                setPlan((current) => ({
                  ...current,
                  [suggestion.categoryId]: suggestion.toCents,
                }))
              }
              style={styles.tipButton}
            />
          </View>
        </Card>
      ))}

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
                <View style={styles.flex}>
                  <AppText variant="bodyStrong" numberOfLines={2}>
                    {category.name}
                  </AppText>
                  <AppText variant="caption" color={over ? 'overInk' : 'inkMuted'}>
                    {t('checkin.actual', {
                      month: formatMonth(month, 'MMMM'),
                      amount: formatMoney(actual),
                    })}
                    {over ? t('checkin.planWas', { amount: money(before) }) : ''}
                  </AppText>
                </View>
                <MoneyInput
                  cents={plan[category.id] ?? null}
                  onChange={(cents) => setPlan((current) => ({ ...current, [category.id]: cents }))}
                  accessibilityLabel={t('checkin.planFor', {
                    name: category.name,
                    month: nextName,
                  })}
                />
              </View>
            );
          })}
          {rows.length > PLAN_ROWS_SHOWN ? (
            <View style={styles.divider}>
              <Button
                variant="text"
                label={
                  showAll ? t('checkin.showFewer') : t('checkin.showAll', { count: rows.length })
                }
                onPress={() => setShowAll(!showAll)}
              />
            </View>
          ) : null}
        </Card>
      )}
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

      <View style={styles.totals}>
        <View style={styles.flex}>
          <AppText variant="caption" color="inkMuted">
            {t('checkin.plannedSpending')}
          </AppText>
          <AppText variant="money">{money(totals.plannedCents)}</AppText>
          {totals.debtCents > 0 || totals.goalCents > 0 ? (
            <AppText variant="caption" color="inkMuted">
              {t('checkin.incl', {
                items: [
                  totals.debtCents > 0
                    ? t('checkin.debtPayments', { amount: money(totals.debtCents) })
                    : '',
                  totals.goalCents > 0
                    ? t('checkin.forGoals', { amount: money(totals.goalCents) })
                    : '',
                ]
                  .filter(Boolean)
                  .join(', '),
              })}
            </AppText>
          ) : null}
        </View>
        <View style={styles.right}>
          <AppText variant="caption" color="inkMuted">
            {totals.leftCents >= 0 ? t('checkin.leftToSave') : t('checkin.moreThanIncome')}
          </AppText>
          <AppText variant="money" color={totals.leftCents >= 0 ? 'evergreen' : 'overInk'}>
            {money(Math.abs(totals.leftCents))}
          </AppText>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.sm },
  flex: { flex: 1, gap: 2 },
  tip: { flexDirection: 'row', gap: space.md },
  tipBody: { flex: 1, gap: space.md, alignItems: 'flex-start' },
  tipButton: { minHeight: sizes.touchTarget, paddingHorizontal: space.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
  totals: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  right: { alignItems: 'flex-end', gap: 2 },
});
