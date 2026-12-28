import {
  Banknote,
  ChevronDown,
  ChevronUp,
  type LucideIcon,
  Plus,
  Wallet,
} from 'lucide-react-native';
import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AppText,
  Button,
  Card,
  CategoryIcon,
  DialogHost,
  IconButton,
  Loading,
  LoadingScreen,
  MoneyInput,
  NavHeader,
  Screen,
  TextField,
} from '@/components';
import { confirmDanger, showNotice } from '@/lib/dialog';
import {
  categoryUsage,
  deleteCategory,
  reportWriteError,
  saveCategories,
  useAllCategories,
  useBudgets,
  type CategoryChange,
} from '@/lib/firebase';
import { askToSave, useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import { useToday } from '@/lib/hooks/useToday';
import { monthInText, movePlan } from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { categoryColors, colors, radius, screenPadding, sizes, space } from '@/theme';
import { colorKeyFor, type IconInput } from '@/components/iconKeys';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { CountUpMoney } from '@/features/home/CountUpMoney';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import type { Budget, Category, Cents, MonthKey } from '@/types';

import { planForMonth } from '@/features/activity/logic';
import { moveTargets } from '@/features/categories/logic';
import { NewCategorySheet } from '@/features/categories/NewCategorySheet';
import { cleanPlan } from '@/features/checkin/logic';

import { move, QUICK_COUNT } from './logic';
import { t, useT } from '@/lib/i18n';
import { NoRevealProvider } from '@/components/revealMissing';

/** Mockup 30: Categories and budgets. Loads, then the form. */
/**
 * iPhone: the "Delete?" popup sits inside the category sheet. Closing the sheet while the popup
 * is still fading out froze the app (every tap blocked until it was reopened), so the delete,
 * which closes the sheet, waits until the popup is gone.
 */
const POPUP_CLOSE_MS = Platform.OS === 'ios' ? 350 : 0;
function afterPopup(action: () => void) {
  setTimeout(action, POPUP_CLOSE_MS);
}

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

type Tint = keyof typeof categoryColors;

/** A section title with a small round colored icon. */
function SectionTitle({
  icon: Icon,
  tint,
  title,
}: {
  icon: LucideIcon;
  tint: Tint;
  title: string;
}) {
  const color = categoryColors[tint];
  return (
    <View style={styles.sectionTitle}>
      <View
        style={[styles.roundIcon, { backgroundColor: color.bg }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Icon size={sizes.iconSmall} color={color.fg} strokeWidth={sizes.iconStroke} />
      </View>
      <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
        {title}
      </AppText>
    </View>
  );
}

/** The floating, see-through "Add a category" button (like Big purchase's Ask Coach). */
function AddButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('categoriesScreen.addCategory')}
      onPress={onPress}
      style={({ pressed }) => [styles.addButton, pressed && styles.addPressed]}
    >
      <Plus size={sizes.iconSmall} color={colors.white} strokeWidth={sizes.iconStroke} />
      <AppText variant="bodyStrong" color="white">
        {t('categoriesScreen.addCategory')}
      </AppText>
    </Pressable>
  );
}

/** What deleting a category takes: it is the last of its kind, unused, or used (entries move). */
type DeleteCheck =
  { kind: 'last' } | { kind: 'unused' } | { kind: 'used'; what: string; targets: Row[] };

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
  const [initial, setInitial] = useState(() =>
    startState(categories, planForMonth(budgets, month)),
  );
  const [form, setForm] = useState(initial);
  // Which kind of category the "new category" popup is adding, if it's open.
  const [adding, setAdding] = useState<Category['kind'] | null>(null);
  // The category popup: rename / archive / delete, or straight to delete (archived ones).
  const [editing, setEditing] = useState<{ row: Row; mode: 'edit' | 'delete' } | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  // Deleted here: kept out of the list until the phone's copy catches up.
  const [deleted, setDeleted] = useState<string[]>([]);

  // Categories added with "Add" (saved right away) join the end of their list.
  const known = new Set([...form.spending, ...form.income, ...form.archived].map((r) => r.id));
  const fresh = categories.filter(
    (c) => !c.archived && !known.has(c.id) && !deleted.includes(c.id),
  );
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

  const large = useLargeText();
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

  /** Whether a category can go, and what moves if it does (asks the phone's copy offline). */
  async function checkDelete(row: Row): Promise<DeleteCheck> {
    const active = [...spending, ...income];
    const targets = moveTargets(active, row);
    const usage = await categoryUsage(hid, row.id);
    const used = usage.entries + usage.bills > 0;
    if (targets.length === 0 && (used || active.some((r) => r.id === row.id))) {
      return { kind: 'last' };
    }
    if (!used) return { kind: 'unused' };
    const parts = [
      usage.entries > 0 ? t('categoriesScreen.entryCount', { count: usage.entries }) : null,
      usage.bills > 0 ? t('categoriesScreen.billCount', { count: usage.bills }) : null,
    ].filter((part): part is string => part !== null);
    const what =
      parts.length === 2 ? t('categoriesScreen.both', { a: parts[0]!, b: parts[1]! }) : parts[0]!;
    return { kind: 'used', what, targets };
  }

  /** Delete now (not part of Save): its entries, bills and plan move to `target`. */
  function deleteRow(row: Row, target: string | null) {
    const without = (state: FormState): FormState => ({
      spending: state.spending.filter((r) => r.id !== row.id),
      income: state.income.filter((r) => r.id !== row.id),
      archived: state.archived.filter((r) => r.id !== row.id),
      plan: movePlan(state.plan, row.id, target),
    });
    setForm(without({ ...form, spending, income }));
    // Deleting is saved right away, so it isn't an unsaved change.
    setInitial(without);
    setDeleted([...deleted, row.id]);
    setEditing(null);
    // Not awaited: works offline.
    deleteCategory(hid, row.id, target).catch(reportWriteError('deleteCategory'));
  }

  const total = spending.reduce((sum, r) => sum + (form.plan[r.id] ?? 0), 0);
  // Each category's saved icon, for the rows and the colors of the plan bar.
  const looks = new Map(categories.map((c) => [c.id, { icon: c.icon, name: c.name }]));
  const look = (row: Row): IconInput => ({
    icon: looks.get(row.id)?.icon,
    name: row.name,
    type: row.kind === 'income' ? 'income' : 'expense',
  });
  const planned = spending.filter((r) => (form.plan[r.id] ?? 0) > 0);

  return (
    <Screen
      backdrop={<WashBackdrop color={colors.mintWash} />}
      footer={<Button label={t('common.save')} onPress={done} />}
      floatFooter
      floating={<AddButton onPress={() => setAdding('expense')} />}
    >
      <NavHeader
        title={t('categoriesScreen.title')}
        left={{ label: t('categoriesScreen.profile'), onPress: () => goBack() }}
      />
      <Rise order={0}>
        <AppText color="inkMuted">
          {t('categoriesScreen.intro', { month: monthInText(month, 'MMMM') })}
        </AppText>
      </Rise>

      <Rise order={1}>
        <Card tone="green" style={styles.hero}>
          <HeroGradient />
          <AppText variant="label" color="onGreenMuted">
            {t('categoriesScreen.plannedFor', { month: monthInText(month, 'MMMM') })}
          </AppText>
          <View style={styles.heroAmount}>
            <CountUpMoney cents={total} whole color="white" variant="display" />
            <AppText color="onGreenMuted">{t('categoriesScreen.perMonth')}</AppText>
          </View>
          {total > 0 ? (
            // One piece per category, as wide as its share of the plan, in its own color.
            <View
              style={styles.planBar}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              {planned.map((row) => (
                <View
                  key={row.id}
                  style={{
                    flex: form.plan[row.id] ?? 0,
                    backgroundColor: categoryColors[colorKeyFor(look(row))].bg,
                  }}
                />
              ))}
            </View>
          ) : null}
          <AppText variant="caption" color="onGreenMuted">
            {t('categoriesScreen.counts', {
              spending: t('categoriesScreen.spendingCount', { count: spending.length }),
              income: t('categoriesScreen.incomeCount', { count: income.length }),
            })}
          </AppText>
        </Card>
      </Rise>

      <Rise order={2}>
        <View style={styles.section}>
          <SectionTitle icon={Wallet} tint="amber" title={t('categoriesScreen.spending')} />
          <Card flush>
            {spending.map((row, index) => (
              <CategoryRow
                key={row.id}
                row={row}
                look={look(row)}
                index={index}
                count={spending.length}
                onMove={(step) => reorder('spending', index, step)}
                onEdit={() => setEditing({ row, mode: 'edit' })}
                right={
                  <MoneyInput
                    cents={form.plan[row.id] ?? null}
                    onChange={(cents) =>
                      setForm({ ...form, plan: { ...form.plan, [row.id]: cents } })
                    }
                    accessibilityLabel={t('categoriesScreen.planPerMonth', { name: row.name })}
                  />
                }
              />
            ))}
          </Card>
        </View>
      </Rise>

      <Rise order={3}>
        <View style={styles.section}>
          <SectionTitle icon={Banknote} tint="green" title={t('categoriesScreen.income')} />
          {income.length > 0 ? (
            <Card flush>
              {income.map((row, index) => (
                <CategoryRow
                  key={row.id}
                  row={row}
                  look={look(row)}
                  index={index}
                  count={income.length}
                  onMove={(step) => reorder('income', index, step)}
                  onEdit={() => setEditing({ row, mode: 'edit' })}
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
        </View>
      </Rise>

      <Rise order={4}>
        <View style={styles.section}>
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
                      {large ? null : <CategoryIcon {...look(row)} />}
                      <View style={styles.flex}>
                        <AppText variant="bodyStrong">{row.name}</AppText>
                        <AppText variant="caption" color="inkMuted">
                          {row.kind === 'income'
                            ? t('categoriesScreen.incomeHidden')
                            : t('categoriesScreen.spendingHidden')}
                        </AppText>
                      </View>
                      <Button
                        variant="dangerText"
                        label={t('categoriesScreen.deleteShort')}
                        accessibilityHint={t('categoriesScreen.deleteShortHint', {
                          name: row.name,
                        })}
                        onPress={() => setEditing({ row, mode: 'delete' })}
                        style={styles.small}
                      />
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
        </View>
      </Rise>

      <NewCategorySheet
        visible={adding !== null}
        kind={adding ?? 'expense'}
        onCancel={() => setAdding(null)}
        onDone={() => setAdding(null)}
      />
      <RenameSheet
        row={editing?.row ?? null}
        mode={editing?.mode ?? 'edit'}
        onCheckDelete={checkDelete}
        onDelete={deleteRow}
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
  look,
  index,
  count,
  subtitle,
  onMove,
  onEdit,
  right,
}: {
  row: Row;
  /** The category's icon (and name, to guess one), for its round colored icon. */
  look: IconInput;
  index: number;
  count: number;
  subtitle?: string;
  onMove: (step: -1 | 1) => void;
  onEdit: () => void;
  right?: ReactNode;
}) {
  const icon = { size: sizes.iconSmall, color: colors.inkMuted, strokeWidth: sizes.iconStroke };
  // With large text the name needs the room.
  const large = useLargeText();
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
      {large ? null : <CategoryIcon {...look} />}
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

interface SheetProps {
  mode: 'edit' | 'delete';
  onCheckDelete: (row: Row) => Promise<DeleteCheck>;
  onDelete: (row: Row, target: string | null) => void;
}

/**
 * Popup to rename, archive or delete a category (archived ones open straight on delete).
 * Cancel asks before dropping a changed name. Deleting a used category first asks where its
 * entries go, in this same popup, then confirms.
 */
function RenameSheet({
  row,
  mode,
  onCheckDelete,
  onDelete,
  onCancel,
  onRename,
  onArchive,
}: SheetProps & {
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
      <NoRevealProvider value={null}>
        {row ? (
          <>
            <RenameBody
              key={`${row.id}-${mode}`}
              row={row}
              mode={mode}
              onCheckDelete={onCheckDelete}
              onDelete={onDelete}
              onCancel={onCancel}
              onRename={onRename}
              onArchive={onArchive}
              leaveRef={leaveRef}
            />
            {/* "Keep the new name?" and "Delete …?" open over this sheet. */}
            <DialogHost />
          </>
        ) : null}
      </NoRevealProvider>
    </Modal>
  );
}

function RenameBody({
  row,
  mode,
  onCheckDelete,
  onDelete,
  onCancel,
  onRename,
  onArchive,
  leaveRef,
}: SheetProps & {
  row: Row;
  onCancel: () => void;
  onRename: (row: Row, name: string) => void;
  onArchive: (row: Row) => void;
  leaveRef: MutableRefObject<() => void>;
}) {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState(row.name);
  const [error, setError] = useState<string | null>(null);
  // edit: name and actions · checking: counting what uses it · asked: a question is open
  // (archived ones, which have no name form) · move: where its entries go.
  const [step, setStep] = useState<'edit' | 'checking' | 'asked' | 'move'>(
    mode === 'delete' ? 'checking' : 'edit',
  );
  const [moving, setMoving] = useState<{ what: string; targets: Row[] } | null>(null);

  /** Back from deleting: to the name, or closed when it opened straight on delete. */
  function backFromDelete() {
    // Often a popup's Cancel or OK: the sheet closes once the popup is gone (see afterPopup).
    if (mode === 'delete') afterPopup(onCancel);
    else setStep('edit');
  }

  async function startDelete() {
    setStep('checking');
    let check: DeleteCheck;
    try {
      check = await onCheckDelete(row);
    } catch {
      setStep(mode === 'delete' ? 'asked' : 'edit');
      showNotice({
        title: t('categoriesScreen.deleteError'),
        tone: 'warning',
        onClose: backFromDelete,
      });
      return;
    }
    // Behind the question: the name form, or (opened straight on delete) just the name.
    if (check.kind !== 'used') setStep(mode === 'delete' ? 'asked' : 'edit');
    if (check.kind === 'last') {
      showNotice({
        title: t(
          row.kind === 'expense' ? 'categoriesScreen.lastSpending' : 'categoriesScreen.lastIncome',
        ),
        message: t('categoriesScreen.lastBody'),
        onClose: backFromDelete,
      });
    } else if (check.kind === 'unused') {
      confirmDanger({
        title: t('categoriesScreen.deleteTitle', { name: row.name }),
        message: t('categoriesScreen.deleteUnused'),
        onConfirm: () => afterPopup(() => onDelete(row, null)),
        onCancel: backFromDelete,
      });
    } else {
      setMoving({ what: check.what, targets: check.targets });
      setStep('move');
    }
  }

  function pickTarget(target: Row) {
    if (!moving) return;
    confirmDanger({
      title: t('categoriesScreen.deleteTitle', { name: row.name }),
      message: t('categoriesScreen.deleteUsed', { what: moving.what, target: target.name }),
      onConfirm: () => afterPopup(() => onDelete(row, target.id)),
    });
  }

  // An archived category's Delete opens this popup straight on the check.
  const started = useRef(false);
  useEffect(() => {
    if (mode !== 'delete' || started.current) return;
    started.current = true;
    void startDelete();
  });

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
    if (step !== 'edit') backFromDelete();
    else if (name.trim() !== row.name)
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
        {step === 'checking' || step === 'asked' ? (
          <>
            <AppText variant="h2" accessibilityRole="header">
              {row.name}
            </AppText>
            {step === 'checking' ? <Loading /> : null}
          </>
        ) : step === 'move' && moving ? (
          <>
            <AppText variant="h2" accessibilityRole="header">
              {t('categoriesScreen.moveTo')}
            </AppText>
            <AppText color="inkMuted">
              {t('categoriesScreen.moveIntro', { name: row.name, what: moving.what })}
            </AppText>
            <ScrollView style={styles.targets}>
              <Card flush>
                {moving.targets.map((target, index) => (
                  <Pressable
                    key={target.id}
                    accessibilityRole="button"
                    accessibilityLabel={target.name}
                    onPress={() => pickTarget(target)}
                    style={({ pressed }) => [
                      styles.target,
                      index > 0 && styles.divider,
                      pressed && styles.pressed,
                    ]}
                  >
                    <AppText>{target.name}</AppText>
                  </Pressable>
                ))}
              </Card>
            </ScrollView>
            <Button variant="dangerText" label={t('common.cancel')} onPress={backFromDelete} />
          </>
        ) : (
          <>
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
                variant="dangerSecondary"
                onPress={leave}
                style={styles.flex}
              />
              <Button
                label={t('categoriesScreen.done')}
                onPress={() => save()}
                style={styles.flex}
              />
            </View>
            <Button
              variant="text"
              label={t('categoriesScreen.archive')}
              accessibilityHint={t('categoriesScreen.archiveHint')}
              onPress={() => onArchive(row)}
            />
            <Button
              variant="dangerText"
              label={t('categoriesScreen.delete')}
              accessibilityHint={t('categoriesScreen.deleteHint')}
              onPress={() => void startDelete()}
            />
          </>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  left: { alignSelf: 'flex-start', paddingHorizontal: space.lg },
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
  section: { gap: space.sm },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  roundIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hero: { gap: space.sm },
  heroAmount: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: space.sm },
  planBar: {
    flexDirection: 'row',
    height: 10,
    gap: 2,
    borderRadius: radius.pill,
    overflow: 'hidden',
    marginVertical: space.xs,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: sizes.touchTarget + 4,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.evergreenGlass,
  },
  addPressed: { opacity: 0.85 },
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
  targets: { maxHeight: 320 },
  target: {
    minHeight: sizes.touchTarget,
    justifyContent: 'center',
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
  },
  pressed: { backgroundColor: colors.mintWash },
});
