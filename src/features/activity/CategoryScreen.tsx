import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  LoadingScreen,
  Money,
  NavHeader,
  ProgressBar,
  Screen,
} from '@/components';
import { EntryRow, entryNames } from '@/features/entries/EntryRow';
import {
  useAccounts,
  useBudgets,
  useCategories,
  useEntriesInMonth,
  useMonths,
} from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import { categoryStatus, formatMoney, formatMonth, isValidMonthKey, toMonthKey } from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { goBack } from '@/lib/navigation';
import { space } from '@/theme';

import { budgetColors, categoryAverage, daysLeftInMonth, planForMonth } from './logic';

/** How many entries show before "See all". */
const FIRST_ENTRIES = 5;

/**
 * Mockup 26: Category detail, opened from Activity: spent vs plan for one month, a gentle note
 * when over (in red, like everywhere), and the category's entries. The numbers here are read only
 * (plans change in the monthly check-in), but tapping an entry opens Edit entry (mockup 27).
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
  const [showAll, setShowAll] = useState(false);

  if (!session) return null;
  if (!categories || !months || !budgets) return <LoadingScreen />;
  const category = categories?.find((c) => c.id === categoryId);
  const plan = planForMonth(budgets ?? [], month);
  const spent = months?.[month]?.byCategory[categoryId] ?? 0;
  const status = categoryStatus(plan[categoryId] ?? 0, spent);
  const daysLeft = daysLeftInMonth(month, today);
  const average = categoryAverage(categoryId, month, months ?? {});
  const names = entryNames(categories ?? [], accounts ?? [], session.household.members);
  const list = entries ?? [];
  const shown = showAll ? list : list.slice(0, FIRST_ENTRIES);
  const name = category?.name ?? 'Category';

  const over = status.state === 'over' && status.plannedCents > 0;
  const tone = budgetColors(status);
  const statusLine = over
    ? `${formatMoney(status.diffCents, { whole: true })} over${daysLeft ? `, with ${daysLeft} days to go` : ''}`
    : status.plannedCents > 0
      ? `${formatMoney(status.remainingCents, { whole: true })} left${daysLeft ? ` for ${daysLeft} more days` : ''}`
      : 'No plan for this category yet.';

  return (
    <Screen>
      <NavHeader
        title={`${name} · ${formatMonth(month, 'MMMM')}`}
        left={{ label: 'Activity', onPress: () => goBack('/activity') }}
      />

      <Card style={styles.summary}>
        <View style={styles.topLine}>
          <Money cents={spent} whole variant="h1" color={tone.text} />
          {status.plannedCents > 0 ? (
            <AppText color="inkMuted">
              of {formatMoney(status.plannedCents, { whole: true })} planned
            </AppText>
          ) : null}
        </View>
        {status.plannedCents > 0 ? (
          <ProgressBar
            value={status.ratio ?? 0}
            tone={tone.bar}
            accessibilityLabel={`${name}: ${formatMoney(spent)} of ${formatMoney(status.plannedCents)}`}
          />
        ) : null}
        <AppText variant="label" color={over ? 'overInk' : 'evergreen'}>
          {statusLine}
        </AppText>
        {average !== null ? (
          <AppText variant="caption" color="inkMuted">
            Average for {name}: {formatMoney(average, { whole: true })} a month.
          </AppText>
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
  flex: { flex: 1, gap: space.xs + 2 },
  header: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
});
