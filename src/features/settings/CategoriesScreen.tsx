import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AppText,
  Button,
  Card,
  DialogHost,
  IconButton,
  LoadingScreen,
  MoneyInput,
  NavHeader,
  Screen,
  TextField,
} from '@/components';
import {
  reportWriteError,
  saveCategories,
  useAllCategories,
  useBudgets,
  type CategoryChange,
} from '@/lib/firebase';
import { askToSave, useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import { useToday } from '@/lib/hooks/useToday';
import { formatMoney, monthInText } from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { colors, radius, screenPadding, sizes, space } from '@/theme';
import type { Budget, Category, Cents, MonthKey } from '@/types';

import { planForMonth } from '@/features/activity/logic';
import { NewCategorySheet } from '@/features/categories/NewCategorySheet';
import { cleanPlan } from '@/features/checkin/logic';

import { move, QUICK_COUNT } from './logic';
import { t, useT } from '@/lib/i18n';

/** Mockup 30: Categories and budgets. Loads, then the form. */
export function CategoriesScreen() {
  useT();
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const categories = useAllCategories(hid);
  const budgets = useBudgets(hid);
  const month = useToday().slice(0, 7);
  if (!session) return null;
  if (!categories || !budgets) return <LoadingScreen />;
  return <CategoriesForm hid={hid} month={month} categories={categories} budgets={budgets} />;
}

interface Row {
  id: string;
  name: string;
  kind: Category['kind'];
}

interface FormState {
  spending: Row[];
  income: Row[];
  archived: Row[];
  plan: Record<string, Cents | null>;
}

function startState(categories: Category[], plan: Record<string, Cents>): FormState {
  const row = (c: Category): Row => ({ id: c.id, name: c.name, kind: c.kind });
  const active = categories.filter((c) => !c.archived);
  return {
    spending: active.filter((c) => c.kind === 'expense').map(row),
    income: active.filter((c) => c.kind === 'income').map(row),
    archived: categories.filter((c) => c.archived).map(row),
    plan: { ...plan },
  };
}

function CategoriesForm({
  hid,
  month,
  categories,
  budgets,
}: {
  hid: string;
  month: MonthKey;
  categories: Category[];
  budgets: Budget[];
}) {
  const [initial] = useState(() => startState(categories, planForMonth(budgets, month)));
  const [form, setForm] = useState(initial);
  // Which kind of category the "new category" popup is adding, if it's open.
  const [adding, setAdding] = useState<Category['kind'] | null>(null);
  const [editing, setEditing] = useState<Row | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  // Categories added with "Add" (saved right away) join the end of their list.
  const known = new Set([...form.spending, ...form.income, ...form.archived].map((r) => r.id));
  const fresh = categories.filter((c) => !c.archived && !known.has(c.id));
  const spending = [
    ...form.spending,
    ...fresh
      .filter((c) => c.kind === 'expense')
      .map((c) => ({ id: c.id, name: c.name, kind: c.kind })),
  ];
  const income = [
    ...form.income,
    ...fresh
      .filter((c) => c.kind === 'income')
      .map((c) => ({ id: c.id, name: c.name, kind: c.kind })),
  ];

  const changed = JSON.stringify(withPlan(form)) !== JSON.stringify(withPlan(initial));

  function save(): boolean {
    const changes: CategoryChange[] = [
      ...spending.map((r, i) => ({ ...r, order: i, quick: i < QUICK_COUNT, archived: false })),
      ...income.map((r, i) => ({ ...r, order: i, quick: i < QUICK_COUNT, archived: false })),
      ...form.archived.map((r, i) => ({ ...r, order: 1000 + i, quick: false, archived: true })),
    ].map(({ id, name, order, quick, archived }) => ({ id, name, order, quick, archived }));
    const active = new Set(spending.map((r) => r.id));
    const plan = cleanPlan(
      Object.fromEntries(Object.entries(form.plan).filter(([id]) => active.has(id))),
    );
    // Not awaited: works offline.
    saveCategories(hid, changes, month, plan).catch(reportWriteError('saveCategories'));
    return true;
  }
  const allowLeaving = useUnsavedChanges(changed, save, { title: t('categoriesScreen.saveTitle') });

  function done() {
    if (changed) save();
    allowLeaving();
    goBack();
  }

  function reorder(kind: 'spending' | 'income', index: number, step: -1 | 1) {
    const list = kind === 'spending' ? spending : income;
    setForm({ ...form, [kind]: move(list, index, step) });
  }

  function rename(row: Row, name: string) {
    const fix = (list: Row[]) => list.map((r) => (r.id === row.id ? { ...r, name } : r));
    setForm({ ...form, spending: fix(spending), income: fix(income) });
  }

  function archive(row: Row) {
    setForm({
      ...form,
      spending: spending.filter((r) => r.id !== row.id),
      income: income.filter((r) => r.id !== row.id),
      archived: [...form.archived, row],
    });
  }

  function restore(row: Row) {
    setForm({
      ...form,
      spending: row.kind === 'expense' ? [...spending, row] : spending,
      income: row.kind === 'income' ? [...income, row] : income,
      archived: form.archived.filter((r) => r.id !== row.id),
    });
  }

  const total = spending.reduce((sum, r) => sum + (form.plan[r.id] ?? 0), 0);

  return (
    <Screen footer={<Button label={t('common.save')} onPress={done} />}>
      <NavHeader
        title={t('categoriesScreen.title')}
        left={{ label: t('categoriesScreen.profile'), onPress: () => goBack() }}
        right={{ label: t('common.add'), onPress: () => setAdding('expense') }}
      />
      <AppText color="inkMuted">
        {t('categoriesScreen.intro', { month: monthInText(month, 'MMMM') })}
      </AppText>

      <AppText variant="h2" accessibilityRole="header">
        {t('categoriesScreen.spending')}
      </AppText>
      <Card flush>
        {spending.map((row, index) => (
          <CategoryRow
            key={row.id}
            row={row}
            index={index}
            count={spending.length}
            onMove={(step) => reorder('spending', index, step)}
            onEdit={() => setEditing(row)}
            right={
              <MoneyInput
                cents={form.plan[row.id] ?? null}
                onChange={(cents) => setForm({ ...form, plan: { ...form.plan, [row.id]: cents } })}
                accessibilityLabel={t('categoriesScreen.planPerMonth', { name: row.name })}
              />
            }
          />
        ))}
      </Card>
      <View style={styles.total}>
        <AppText color="inkMuted" style={styles.flex}>
          {t('categoriesScreen.totalPlanned')}
        </AppText>
        <AppText variant="bodyStrong">
          {t('categoriesScreen.aMonth', { amount: formatMoney(total, { whole: true }) })}
        </AppText>
      </View>

      <AppText variant="h2" accessibilityRole="header">
        {t('categoriesScreen.income')}
      </AppText>
      {income.length > 0 ? (
        <Card flush>
          {income.map((row, index) => (
            <CategoryRow
              key={row.id}
              row={row}
              index={index}
              count={income.length}
              onMove={(step) => reorder('income', index, step)}
              onEdit={() => setEditing(row)}
            />
          ))}
        </Card>
      ) : null}
      <Button
        variant="text"
        label={t('categoriesScreen.addIncome')}
        onPress={() => setAdding('income')}
        style={styles.left}
      />

      {form.archived.length > 0 ? (
        <>
          <Button
            variant="text"
            label={t(
              showArchived ? 'categoriesScreen.hideArchived' : 'categoriesScreen.showArchived',
              {
                count: form.archived.length,
              },
            )}
            onPress={() => setShowArchived(!showArchived)}
            style={styles.left}
          />
          {showArchived ? (
            <Card flush>
              {form.archived.map((row, index) => (
                <View key={row.id} style={[styles.row, index > 0 && styles.divider]}>
                  <View style={styles.flex}>
                    <AppText variant="bodyStrong">{row.name}</AppText>
                    <AppText variant="caption" color="inkMuted">
                      {row.kind === 'income'
                        ? t('categoriesScreen.incomeHidden')
                        : t('categoriesScreen.spendingHidden')}
                    </AppText>
                  </View>
                  <Button
                    variant="secondary"
                    label={t('categoriesScreen.restore')}
                    accessibilityHint={t('categoriesScreen.restoreHint', { name: row.name })}
                    onPress={() => restore(row)}
                    style={styles.small}
                  />
                </View>
              ))}
            </Card>
          ) : null}
        </>
      ) : null}

      <AppText variant="caption" color="inkMuted">
        {t('categoriesScreen.archivedNote')}
      </AppText>

      <NewCategorySheet
        visible={adding !== null}
        kind={adding ?? 'expense'}
        onCancel={() => setAdding(null)}
        onDone={() => setAdding(null)}
      />
      <RenameSheet
        row={editing}
        onCancel={() => setEditing(null)}
        onRename={(row, name) => {
          rename(row, name);
          setEditing(null);
        }}
        onArchive={(row) => {
          archive(row);
          setEditing(null);
        }}
      />
    </Screen>
  );
}

/** What the "changed?" check compares: lists and names in order, and filled plan amounts. */
function withPlan(state: FormState) {
  return { ...state, plan: cleanPlan(state.plan) };
}

function CategoryRow({
  row,
  index,
  count,
  subtitle,
  onMove,
  onEdit,
  right,
}: {
  row: Row;
  index: number;
  count: number;
  subtitle?: string;
  onMove: (step: -1 | 1) => void;
  onEdit: () => void;
  right?: ReactNode;
}) {
  const icon = { size: sizes.iconSmall, color: colors.inkMuted, strokeWidth: sizes.iconStroke };
  return (
    <View style={[styles.row, index > 0 && styles.divider]}>
      <View style={styles.arrows}>
        {index > 0 ? (
          <IconButton
            icon={<ChevronUp {...icon} />}
            accessibilityLabel={t('categoriesScreen.moveUp', { name: row.name })}
            onPress={() => onMove(-1)}
          />
        ) : (
          <View style={styles.arrowSpace} />
        )}
        {index < count - 1 ? (
          <IconButton
            icon={<ChevronDown {...icon} />}
            accessibilityLabel={t('categoriesScreen.moveDown', { name: row.name })}
            onPress={() => onMove(1)}
          />
        ) : (
          <View style={styles.arrowSpace} />
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${row.name}${subtitle ? `, ${subtitle}` : ''}`}
        accessibilityHint={t('categoriesScreen.renameHint')}
        onPress={onEdit}
        style={styles.name}
      >
        <AppText variant="bodyStrong" numberOfLines={2}>
          {row.name}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" color="inkMuted">
            {subtitle}
          </AppText>
        ) : null}
      </Pressable>
      {right}
    </View>
  );
}

/** Popup to rename a category or archive it. Cancel asks before dropping a changed name. */
function RenameSheet({
  row,
  onCancel,
  onRename,
  onArchive,
}: {
  row: Row | null;
  onCancel: () => void;
  onRename: (row: Row, name: string) => void;
  onArchive: (row: Row) => void;
}) {
  const leaveRef = useRef(onCancel);
  return (
    <Modal
      visible={row !== null}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={() => leaveRef.current()}
    >
      {row ? (
        <>
          <RenameBody
            row={row}
            onCancel={onCancel}
            onRename={onRename}
            onArchive={onArchive}
            leaveRef={leaveRef}
          />
          {/* "Keep the new name?" opens over this sheet. */}
          <DialogHost />
        </>
      ) : null}
    </Modal>
  );
}

function RenameBody({
  row,
  onCancel,
  onRename,
  onArchive,
  leaveRef,
}: {
  row: Row;
  onCancel: () => void;
  onRename: (row: Row, name: string) => void;
  onArchive: (row: Row) => void;
  leaveRef: MutableRefObject<() => void>;
}) {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState(row.name);
  const [error, setError] = useState<string | null>(null);

  function save(): boolean {
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t('categoriesScreen.noName'));
      return false;
    }
    onRename(row, trimmed.slice(0, 40));
    return true;
  }

  function leave() {
    if (name.trim() !== row.name)
      askToSave(save, onCancel, { title: t('categoriesScreen.keepName') });
    else onCancel();
  }

  useEffect(() => {
    leaveRef.current = leave;
  });

  return (
    <KeyboardAvoidingView
      style={styles.scrim}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View
        style={[styles.sheet, { paddingBottom: insets.bottom + space.lg }]}
        accessibilityViewIsModal
      >
        <AppText variant="h2" accessibilityRole="header">
          {row.name}
        </AppText>
        <TextField
          label={t('categoriesScreen.name')}
          value={name}
          error={!!error}
          maxLength={40}
          autoCapitalize="sentences"
          onChangeText={(text) => {
            setName(text);
            setError(null);
          }}
        />
        {error ? (
          <AppText color="overInk" accessibilityLiveRegion="polite">
            {error}
          </AppText>
        ) : null}
        <View style={styles.buttons}>
          <Button
            label={t('common.cancel')}
            variant="secondary"
            onPress={leave}
            style={styles.flex}
          />
          <Button label={t('categoriesScreen.done')} onPress={() => save()} style={styles.flex} />
        </View>
        <Button
          variant="text"
          label={t('categoriesScreen.archive')}
          accessibilityHint={t('categoriesScreen.archiveHint')}
          onPress={() => onArchive(row)}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  left: { alignSelf: 'flex-start', paddingHorizontal: 0 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
  arrows: { flexDirection: 'row' },
  arrowSpace: { width: sizes.touchTarget },
  name: { flex: 1, minHeight: sizes.touchTarget, justifyContent: 'center', gap: 2 },
  total: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  small: { minHeight: sizes.touchTarget, paddingHorizontal: space.lg },
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  sheet: {
    backgroundColor: colors.linen,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    padding: screenPadding,
    gap: space.md,
  },
  buttons: { flexDirection: 'row', gap: space.md },
});
