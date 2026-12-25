import { ChartPie, Trash2 } from 'lucide-react-native';
import { addMonths } from 'date-fns';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  DateField,
  IconButton,
  MissingBox,
  MoneyInput,
  Screen,
  StepHeader,
  TextField,
} from '@/components';
import { ordinal } from '@/features/bills/logic';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { confirmDanger } from '@/lib/dialog';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { useToday } from '@/lib/hooks/useToday';
import { t as text, useT } from '@/lib/i18n';
import { formatMoney, parseDateKey, toDateKey } from '@/lib/money';
import { colors, sizes, space } from '@/theme';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';

import { OnboardingHero } from './OnboardingHero';
import { newKey, type CategoryDraft } from './draft';
import { useOnboarding } from './OnboardingContext';
import { budgetProblem, expectedMonthlyIncome, monthlyDebtPayments, plannedSpending } from './plan';
import { useStepChanged } from './useStepChanged';

/** Mockup 6: Plan your spending (step 3 of 4). */
export function BudgetScreen() {
  const t = useT();
  const { draft, update } = useOnboarding();
  const [categories, setCategories] = useState<CategoryDraft[]>(draft.categories);
  const [newName, setNewName] = useState('');
  // Set by Continue: the message and red outlines stay until the step is complete.
  const [tried, setTried] = useState(false);
  const problem = tried ? budgetProblem(categories) : null;

  const large = useLargeText();

  /** Josue's rule: a red trash takes a spending kind off the plan (after asking), no checkboxes. */
  function removeCategory(category: CategoryDraft) {
    confirmDanger({
      title: text('onboarding.budget.removeTitle', { name: category.label }),
      message: text('onboarding.budget.removeBody'),
      confirmLabel: text('onboarding.budget.removeConfirm'),
      onConfirm: () => setCategories((list) => list.filter((c) => c.key !== category.key)),
    });
  }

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
    if (budgetProblem(categories)) {
      setTried(true);
      return;
    }
    update({ categories });
    router.push('/goal');
  }

  const today = useToday();
  const debts = monthlyDebtPayments(draft.debts);
  const planned = plannedSpending(categories) + debts;
  const left = expectedMonthlyIncome(draft.incomes) - planned;
  const rentName = categories.find((category) => category.bill)?.name ?? '';

  return (
    <Screen
      backdrop={<WashBackdrop color={colors.mintWash} />}
      floatFooter
      footer={
        <>
          {problem ? (
            <AppText color="overInk" align="center" accessibilityLiveRegion="polite">
              {problem === 'few'
                ? t('onboarding.budget.needThree')
                : problem === 'amounts'
                  ? t('onboarding.budget.needAmounts')
                  : t('onboarding.budget.needDueDate', {
                      name: rentName,
                      lower: rentName.toLowerCase(),
                    })}
            </AppText>
          ) : null}
          <Button label={t('common.continue')} onPress={next} />
        </>
      }
    >
      <StepHeader step={3} onBack={() => router.back()} />
      <Rise order={0}>
        <OnboardingHero
          icon={ChartPie}
          title={t('onboarding.budget.title')}
          intro={t('onboarding.budget.intro')}
        />
      </Rise>
      <Rise order={1} style={styles.body}>
        {/* At least 3 ticked (Josue's rule): the list is outlined while there are fewer. */}
        <MissingBox missing={problem === 'few'}>
          <Card flush>
            {categories.map((category, index) => {
              const amount = (
                <MoneyInput
                  cents={category.plannedCents}
                  placeholder={category.example ?? 10000}
                  onChange={(plannedCents) => change(category.key, { plannedCents })}
                  error={problem === 'amounts' && !category.plannedCents}
                  accessibilityLabel={t('onboarding.budget.amountLabel', {
                    name: category.label,
                  })}
                />
              );
              const trash = (
                <IconButton
                  accessibilityLabel={t('common.remove', { name: category.label })}
                  onPress={() => removeCategory(category)}
                  icon={
                    <Trash2
                      size={sizes.iconSmall}
                      color={colors.overInk}
                      strokeWidth={sizes.iconStroke}
                    />
                  }
                />
              );
              return (
                <View
                  key={category.key}
                  style={[styles.row, large && styles.rowLarge, index > 0 && styles.divider]}
                >
                  <AppText variant="bodyStrong" style={large ? undefined : styles.flex}>
                    {category.label}
                  </AppText>
                  {large ? (
                    <View style={styles.rowEnd}>
                      <View style={styles.flex}>{amount}</View>
                      {trash}
                    </View>
                  ) : (
                    <>
                      {amount}
                      {trash}
                    </>
                  )}
                </View>
              );
            })}
            <View style={styles.addRow}>
              <View style={styles.flex}>
                <TextField
                  label={t('onboarding.budget.newCategory')}
                  hideLabel
                  placeholder={t('onboarding.budget.newExample')}
                  value={newName}
                  maxLength={40}
                  onChangeText={setNewName}
                  onSubmitEditing={addCategory}
                  returnKeyType="done"
                />
              </View>
              <Button
                variant="text"
                label={t('common.add')}
                onPress={addCategory}
                disabled={!newName.trim()}
              />
            </View>
          </Card>
        </MissingBox>

        {/* Rent is one payment a month: its due date (required) makes it a bill too. */}
        {categories
          .filter((category) => category.bill)
          .map((category) => (
            <Card key={category.key} style={styles.due}>
              <DateField
                label={t('onboarding.budget.dueNext', {
                  name: category.name,
                  lower: category.name.toLowerCase(),
                })}
                placeholder={t('onboarding.budget.pickDate')}
                value={category.dueNext ?? null}
                error={problem === 'dueDate' && !category.dueNext}
                min={today}
                max={toDateKey(addMonths(parseDateKey(today), 2))}
                hint={
                  !category.dueNext
                    ? t('onboarding.budget.billHint')
                    : category.plannedCents
                      ? t('onboarding.budget.billSet', {
                          amount: formatMoney(category.plannedCents),
                          day: ordinal(parseDateKey(category.dueNext).getDate()),
                        })
                      : t('onboarding.budget.billNeedsAmount', {
                          name: category.name,
                          lower: category.name.toLowerCase(),
                        })
                }
                onChange={(dueNext) => change(category.key, { dueNext })}
              />
            </Card>
          ))}

        <View style={styles.total}>
          <AppText variant="caption" color="inkMuted" style={styles.flex}>
            {debts > 0
              ? t('onboarding.budget.plannedWithDebts', {
                  debts: formatMoney(debts, { whole: true }),
                  amount: formatMoney(planned, { whole: true }),
                })
              : t('onboarding.budget.planned', { amount: formatMoney(planned, { whole: true }) })}
          </AppText>
          <AppText variant="label" color={left >= 0 ? 'evergreen' : 'overInk'}>
            {left >= 0
              ? t('onboarding.budget.left', { amount: formatMoney(left, { whole: true }) })
              : t('onboarding.budget.over', { amount: formatMoney(-left, { whole: true }) })}
          </AppText>
        </View>
      </Rise>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.lg },
  flex: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.sm,
    paddingLeft: space.lg,
    paddingRight: space.xs,
  },
  rowLarge: { flexDirection: 'column', alignItems: 'stretch' },
  rowEnd: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  total: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  due: { gap: space.sm },
});
