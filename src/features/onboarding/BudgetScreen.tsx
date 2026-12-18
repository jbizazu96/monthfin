import { addMonths } from 'date-fns';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  CheckRow,
  DateField,
  MoneyInput,
  Screen,
  StepHeader,
  TextField,
} from '@/components';
import { ordinal } from '@/features/bills/logic';
import { useToday } from '@/lib/hooks/useToday';
import { formatMoney, parseDateKey, toDateKey } from '@/lib/money';
import { space } from '@/theme';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';

import { newKey, type CategoryDraft } from './draft';
import { useOnboarding } from './OnboardingContext';
import { expectedMonthlyIncome, monthlyDebtPayments, plannedSpending } from './plan';
import { useStepChanged } from './useStepChanged';

/** Mockup 6: Plan your spending (step 3 of 4). */
export function BudgetScreen() {
  const { draft, update } = useOnboarding();
  const [categories, setCategories] = useState<CategoryDraft[]>(draft.categories);
  const [newName, setNewName] = useState('');

  const change = (key: string, changes: Partial<CategoryDraft>) =>
    setCategories((list) => list.map((c) => (c.key === key ? { ...c, ...changes } : c)));

  function addCategory() {
    const name = newName.trim();
    if (!name) return;
    setCategories((list) => [
      ...list,
      {
        key: newKey('cat'),
        name,
        label: name,
        icon: 'circle',
        checked: true,
        plannedCents: null,
        quick: false,
      },
    ]);
    setNewName('');
  }

  // Going back with plans changed (or a category name typed) asks YES / NO to keep them.
  useUnsavedChanges(
    useStepChanged(
      { categories, newName: newName.trim() },
      { categories: draft.categories, newName: '' },
    ),
    () => {
      const name = newName.trim();
      update({
        categories: name
          ? [
              ...categories,
              {
                key: newKey('cat'),
                name,
                label: name,
                icon: 'circle',
                checked: true,
                plannedCents: null,
                quick: false,
              },
            ]
          : categories,
      });
      return true;
    },
  );

  function next() {
    update({ categories });
    router.push('/goal');
  }

  const today = useToday();
  const debts = monthlyDebtPayments(draft.debts);
  const planned = plannedSpending(categories) + debts;
  const left = expectedMonthlyIncome(draft.incomes) - planned;

  return (
    <Screen footer={<Button label="Continue" onPress={next} />}>
      <StepHeader step={3} onBack={() => router.back()} />
      <View style={styles.intro}>
        <AppText variant="h1" accessibilityRole="header">
          Plan your spending
        </AppText>
        <AppText color="inkMuted">
          A rough amount for each. Add anything else you spend on below.
        </AppText>
      </View>

      <Card flush>
        {categories.map((category, index) => (
          <CheckRow
            key={category.key}
            checkboxSide="left"
            divider={index > 0}
            title={category.label}
            checked={category.checked}
            onToggle={() => change(category.key, { checked: !category.checked })}
            right={
              category.checked ? (
                <MoneyInput
                  cents={category.plannedCents}
                  placeholder={category.example ?? '$100'}
                  onChange={(plannedCents) => change(category.key, { plannedCents })}
                  accessibilityLabel={`${category.label} amount per month`}
                />
              ) : null
            }
          />
        ))}
        <View style={styles.addRow}>
          <View style={styles.flex}>
            <TextField
              label="New category"
              hideLabel
              placeholder="Add your own, like Childcare or Pets"
              value={newName}
              maxLength={40}
              onChangeText={setNewName}
              onSubmitEditing={addCategory}
              returnKeyType="done"
            />
          </View>
          <Button variant="text" label="Add" onPress={addCategory} disabled={!newName.trim()} />
        </View>
      </Card>

      {/* Rent is one payment a month: its due date makes it a bill too (optional). */}
      {categories
        .filter((category) => category.bill && category.checked)
        .map((category) => (
          <Card key={category.key} style={styles.due}>
            <DateField
              label={`When is ${category.name.toLowerCase()} due next? (optional)`}
              placeholder="Pick a date, or skip"
              value={category.dueNext ?? null}
              min={today}
              max={toDateKey(addMonths(parseDateKey(today), 2))}
              hint={
                !category.dueNext
                  ? 'We’ll add it to Bills and remind you before it’s due.'
                  : category.plannedCents
                    ? `A monthly bill of ${formatMoney(category.plannedCents)}, every month on the ${ordinal(parseDateKey(category.dueNext).getDate())}.`
                    : `Add the ${category.name.toLowerCase()} amount above to make it a bill.`
              }
              onChange={(dueNext) => change(category.key, { dueNext })}
            />
          </Card>
        ))}

      <View style={styles.total}>
        <AppText variant="caption" color="inkMuted" style={styles.flex}>
          Planned{debts > 0 ? ` incl. ${formatMoney(debts, { whole: true })} debts` : ''}:{' '}
          {formatMoney(planned, { whole: true })}
        </AppText>
        <AppText variant="label" color={left >= 0 ? 'evergreen' : 'overInk'}>
          {left >= 0
            ? `${formatMoney(left, { whole: true })} left`
            : `${formatMoney(-left, { whole: true })} more than income`}
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.sm },
  flex: { flex: 1 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md },
  total: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  due: { gap: space.sm },
});
