import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  Money,
  MoneyInput,
  NavHeader,
  ProgressBar,
  Screen,
} from '@/components';
import { EntryRow, entryNames } from '@/features/entries/EntryRow';
import {
  reportWriteError,
  setPlannedAmount,
  useAccounts,
  useBudgets,
  useCategories,
  useEntriesInMonth,
  useMonths,
} from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import { categoryStatus, formatMoney, formatMonth, isValidMonthKey, toMonthKey } from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { space } from '@/theme';

import { categoryAverage, daysLeftInMonth, planForMonth, suggestedPlan } from './logic';

/** How many entries show before "See all". */
const FIRST_ENTRIES = 5;

/**
 * Mockup 26: Category detail. Spent vs plan for one month, a gentle note when over (amber,
 * never red), the category's entries, and changing the plan for this month.
 */
export function CategoryScreen() {
  const params = useLocalSearchParams<{ id: string; month?: string }>();
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const today = useToday();
  const month =
    params.month && isValidMonthKey(params.month) ? params.month : toMonthKey(new Date());
  const categoryId = params.id ?? '';
  const categories = useCategories(hid);
  const accounts = useAccounts(hid);
  const months = useMonths(hid);
  const budgets = useBudgets(hid);
  const entries = useEntriesInMonth(hid, month, categoryId);
  const [editing, setEditing] = useState(false);
  const [newPlan, setNewPlan] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);

  if (!session) return null;
  const category = categories?.find((c) => c.id === categoryId);
  const plan = planForMonth(budgets ?? [], month);
  const spent = months?.[month]?.byCategory[categoryId] ?? 0;
  const status = categoryStatus(plan[categoryId] ?? 0, spent);
  const daysLeft = daysLeftInMonth(month, today);
  const average = categoryAverage(categoryId, month, months ?? {});
  const suggestion =
    average !== null && average > status.plannedCents ? suggestedPlan(average) : null;
  const names = entryNames(categories ?? [], accounts ?? [], session.household.members);
  const list = entries ?? [];
  const shown = showAll ? list : list.slice(0, FIRST_ENTRIES);
  const name = category?.name ?? 'Category';

  function savePlan(cents: number) {
    // Not awaited: saved on the phone at once, sent when online.
    setPlannedAmount(hid, month, plan, categoryId, cents).catch(
      reportWriteError('setPlannedAmount'),
    );
    setEditing(false);
    setNewPlan(null);
  }

  const over = status.state === 'over' && status.plannedCents > 0;
  const statusLine = over
    ? `${formatMoney(status.diffCents, { whole: true })} over${daysLeft ? `, with ${daysLeft} days to go` : ''}`
    : status.plannedCents > 0
      ? `${formatMoney(status.remainingCents, { whole: true })} left${daysLeft ? ` for ${daysLeft} more days` : ''}`
      : 'No plan for this category yet.';

  return (
    <Screen>
      <NavHeader
        title={`${name} · ${formatMonth(month, 'MMMM')}`}
        left={{ label: 'Activity', onPress: () => router.back() }}
        right={{ label: editing ? 'Cancel' : 'Edit', onPress: () => setEditing(!editing) }}
      />

      <Card style={styles.summary}>
        <View style={styles.topLine}>
          <Money cents={spent} whole variant="h1" />
          {status.plannedCents > 0 ? (
            <AppText color="inkMuted">
              of {formatMoney(status.plannedCents, { whole: true })} planned
            </AppText>
          ) : null}
        </View>
        {status.plannedCents > 0 ? (
          <ProgressBar
            value={status.ratio ?? 0}
            tone={over ? 'amber' : status.state === 'heads_up' ? 'harvest' : 'evergreen'}
            accessibilityLabel={`${name}: ${formatMoney(spent)} of ${formatMoney(status.plannedCents)}`}
          />
        ) : null}
        <AppText variant="label" color={over ? 'amberInk' : 'evergreen'}>
          {statusLine}
        </AppText>
        {average !== null ? (
          <AppText variant="caption" color="inkMuted">
            Average for {name}: {formatMoney(average, { whole: true })} a month.
            {suggestion
              ? ` A plan of ${formatMoney(suggestion, { whole: true })} may fit better.`
              : ''}
          </AppText>
        ) : null}
        {suggestion && !editing ? (
          <Button
            variant="secondary"
            label={`Change plan to ${formatMoney(suggestion, { whole: true })}`}
            onPress={() => savePlan(suggestion)}
            style={styles.suggest}
          />
        ) : null}
        {editing ? (
          <View style={styles.editRow}>
            <View style={styles.flex}>
              <AppText variant="label" color="inkMuted">
                Plan for {formatMonth(month, 'MMMM')}
              </AppText>
              <MoneyInput
                size="field"
                cents={newPlan ?? status.plannedCents}
                placeholder="$500"
                onChange={setNewPlan}
                accessibilityLabel={`Plan for ${name}`}
              />
            </View>
            <Button
              label="Save"
              onPress={() => savePlan(newPlan ?? status.plannedCents)}
              style={styles.saveButton}
            />
          </View>
        ) : null}
      </Card>

      <View style={styles.header}>
        <AppText variant="h2" accessibilityRole="header">
          Entries
        </AppText>
        <AppText variant="caption" color="inkMuted">
          {list.length} this month
        </AppText>
      </View>
      {list.length === 0 ? (
        <Card>
          <AppText color="inkMuted">Nothing logged in {name} this month.</AppText>
        </Card>
      ) : (
        <Card flush>
          {shown.map((entry, index) => (
            <EntryRow key={entry.id} entry={entry} names={names} divider={index > 0} showDate />
          ))}
          {list.length > FIRST_ENTRIES && !showAll ? (
            <Button
              variant="text"
              label={`See all ${list.length}`}
              onPress={() => setShowAll(true)}
            />
          ) : null}
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: { gap: space.md },
  topLine: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  suggest: { alignSelf: 'flex-start' },
  editRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md },
  flex: { flex: 1, gap: space.xs + 2 },
  saveButton: { minWidth: 96 },
  header: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
});
