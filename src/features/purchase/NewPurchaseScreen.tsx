import { router } from 'expo-router';
import {
  Calculator,
  KeyRound,
  Landmark,
  Percent,
  PiggyBank,
  Wrench,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  CategoryIcon,
  MissingBox,
  MoneyInput,
  MonthField,
  NavHeader,
  Screen,
  TextField,
} from '@/components';
import { colorKeyFor, type IconKey } from '@/components/iconKeys';
// Its own import: the animation library would load in every test that uses the components.
import { GlassSwitch } from '@/components/GlassSwitch';
import { PickTiles } from '@/features/add/PickTiles';
import { Rise } from '@/features/home/Rise';
import { termLabel } from '@/features/loan/logic';
import {
  createGoal,
  reportWriteError,
  useBudgets,
  useCategories,
  useRecurring,
} from '@/lib/firebase';
import { planForMonth } from '@/features/activity/logic';
import { useToday } from '@/lib/hooks/useToday';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import {
  addMonthsToKey,
  decimalMark,
  formatMoney,
  formatMonth,
  monthlyToSave,
  monthsToSave,
  toMonthKey,
} from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { AskCoachButton } from '@/features/coach/AskCoachButton';
import { useHousehold } from '@/lib/session';
import { categoryColors, colors, radius, sizes, space } from '@/theme';
import type { Cents, MonthKey, PurchaseKind, PurchasePay, PurchasePlan } from '@/types';

import {
  currentRent,
  draftToParams,
  savingBase,
  loanDefaults,
  payOptions,
  purchaseKinds,
  purchaseKind,
  purchaseNumbers,
  termChoices,
  type PurchaseDraft,
  previewLines,
  purchaseQuestions,
  type PreviewLine,
} from './logic';
import { WashBackdrop } from './WashBackdrop';
import { t, useT } from '@/lib/i18n';

/** The longest loan they can type, in months (40 years). */
const MAX_TERM_MONTHS = 480;

/** Each kind's round icon (and so its color, as on Quick add's tiles). */
const KIND_ICONS: Record<PurchaseKind, IconKey> = {
  car: 'car',
  home: 'house',
  home_repair: 'wrench',
  trip: 'plane',
  furniture: 'sofa',
  other: 'shapes',
};

/** The icons of the "Your plan so far" lines. */
const LINE_ICONS: Record<PreviewLine['kind'], { icon: LucideIcon; color: string }> = {
  save: { icon: PiggyBank, color: colors.evergreen },
  loan: { icon: Landmark, color: categoryColors.blue.fg },
  rate: { icon: Percent, color: colors.amberInk },
  run: { icon: Wrench, color: categoryColors.olive.fg },
  freed: { icon: KeyRound, color: colors.evergreen },
};

/** "When" goes up to 10 years out. */
const MAX_MONTHS = 120;

/** 6.5 shows as 6,5 in French. */
const rateText = (apr: number) => String(apr).replace('.', decimalMark());

/**
 * Big purchase planner, step 1 (design: MonthFin-big-purchase-and-debt-payoff.pdf, A1):
 * what it is, the price, when, and how they'll pay. "Can we afford it?" checks it against
 * their real months on the next screen; nothing is saved until the end.
 */
export function NewPurchaseScreen() {
  useT();
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const today = useToday();
  const currentMonth = toMonthKey(new Date());

  // Nothing is picked for them (Josue's rule); picking a kind fills in a name they can change.
  const [kind, setKind] = useState<PurchaseKind | null>(null);
  const [name, setName] = useState('');
  const [price, setPrice] = useState<Cents | null>(null);
  // When and how to pay are picked by them too: empty until chosen (Josue's rule).
  const [month, setMonth] = useState<MonthKey | null>(null);
  // Cash and Mix: the month saving starts (required, empty until picked; Josue's rule).
  const [start, setStart] = useState<MonthKey | null>(null);
  const [pay, setPay] = useState<PurchasePay | null>(null);
  const [down, setDown] = useState<Cents | null>(null);
  // Empty until typed (Josue's rule); the box shows a usual rate for the kind as an example.
  const [rate, setRate] = useState('');
  const [term, setTerm] = useState(loanDefaults('car').termMonths);
  // "Other" length (Josue's request): the months they type, or null while a usual length is on.
  const [customTerm, setCustomTerm] = useState<string | null>(null);
  const customMonths = customTerm === null ? null : Number(customTerm.trim());
  const termMonths = customMonths === null ? term : customMonths;
  const [running, setRunning] = useState<Cents | null>(null);
  // Home (Josue's request): the rent or mortgage that stops after moving, required (0 is fine),
  // filled in from their Rent bill or plan when there is one.
  const [freed, setFreed] = useState<Cents | null>(null);
  const categories = useCategories(hid);
  const recurring = useRecurring(hid);
  const budgets = useBudgets(hid);
  const rentNow =
    categories && recurring && budgets
      ? currentRent(categories, recurring, planForMonth(budgets, currentMonth))
      : null;
  const [error, setError] = useState<string | null>(null);

  const option = purchaseKind(kind ?? 'other');
  const borrowing = pay === 'loan' || pay === 'mix';
  const rateNumber = Number(rate.replace(',', '.'));
  const plan: PurchasePlan = {
    kind: kind ?? 'other',
    priceCents: price ?? 0,
    pay: pay ?? 'cash',
    downPaymentCents: pay === 'mix' ? (down ?? 0) : 0,
    rateBps: Number.isFinite(rateNumber) ? Math.round(rateNumber * 100) : 0,
    termMonths: borrowing && Number.isInteger(termMonths) && termMonths > 0 ? termMonths : 0,
    runningCents: running ?? 0,
    ...(kind === 'home' ? { freedCents: freed ?? 0 } : {}),
  };
  const numbers = purchaseNumbers(plan);

  /** Show what's missing; always null. */
  function fail(message: string): null {
    setError(message);
    return null;
  }

  /** The draft, or null with the reason shown. */
  function read(): PurchaseDraft | null {
    if (!kind) return fail(t('purchase.pickKind'));
    if (!name.trim()) return fail(t('purchase.noName'));
    if (!price || price <= 0) return fail(t('purchase.noPrice'));
    if (!month) return fail(t('purchase.noMonth'));
    if (!pay) return fail(t('purchase.noPay'));
    const saving = pay === 'cash' || pay === 'mix';
    if (saving && !start) return fail(t('purchase.noStart'));
    if (saving && start && start > month) return fail(t('purchase.startAfterWhen'));
    if (pay === 'mix' && (!down || down <= 0)) return fail(t('purchase.noDown'));
    if (pay === 'mix' && (down ?? 0) >= price) return fail(t('purchase.downAll'));
    if (kind === 'home' && freed === null) return fail(t('purchase.noFreed'));
    if (borrowing && !rate.trim()) return fail(t('purchase.noRate'));
    if (borrowing && (!Number.isFinite(rateNumber) || rateNumber < 0 || rateNumber > 100)) {
      return fail(t('purchase.badRate'));
    }
    if (
      borrowing &&
      customMonths !== null &&
      (!customTerm?.trim() ||
        !Number.isInteger(customMonths) ||
        customMonths < 1 ||
        customMonths > MAX_TERM_MONTHS)
    ) {
      return fail(t('purchase.noTerm', { max: MAX_TERM_MONTHS }));
    }
    return {
      name: name.trim().slice(0, 60),
      month,
      ...(saving && start ? { start } : {}),
      plan,
    };
  }

  /** "YES" when leaving: save it as a savings goal right away, at the plain pace. */
  function write(): boolean {
    const draft = read();
    if (!draft) return false;
    const { saveCents } = purchaseNumbers(draft.plan);
    createGoal(
      hid,
      {
        name: draft.name,
        type: 'save',
        targetCents: saveCents,
        targetDate: draft.month,
        ...(draft.start ? { startMonth: draft.start } : {}),
        monthlyCents: monthlyToSave(
          saveCents,
          monthsToSave(savingBase(draft, currentMonth), draft.month),
        ),
        purchase: draft.plan,
      },
      today,
    ).catch(reportWriteError('createGoal'));
    return true;
  }

  // A full loan has nothing to save toward, so there is nothing to keep when leaving.
  const dirty =
    pay !== 'loan' &&
    (price !== null ||
      kind !== null ||
      name.trim() !== '' ||
      month !== null ||
      start !== null ||
      pay !== null);
  useUnsavedChanges(dirty, write, {
    title: t('purchase.saveTitle'),
    message: t('purchase.saveBody'),
  });

  function next() {
    const draft = read();
    if (!draft) return;
    router.push({ pathname: '/purchase/check', params: draftToParams(draft) });
  }

  function pickKind(next: PurchaseKind) {
    // Keep a name they typed; replace one we filled in.
    const isDefault = purchaseKinds().some((k) => k.defaultName === name) || !name.trim();
    if (isDefault) setName(purchaseKind(next).defaultName);
    setTerm(loanDefaults(next).termMonths);
    setCustomTerm(null);
    if (next === 'home' && kind !== 'home') setFreed(rentNow);
    setKind(next);
    setError(null);
  }

  if (!session) return null;
  const wash = kind
    ? categoryColors[colorKeyFor({ icon: KIND_ICONS[kind], type: 'expense' })].bg
    : colors.mintWash;
  const preview =
    kind && month && pay && (pay === 'loan' || start)
      ? previewLines(plan, month, currentMonth, rate.trim() !== '', start ?? undefined)
      : [];

  return (
    <Screen
      backdrop={<WashBackdrop color={wash} />}
      floatFooter
      floating={
        <AskCoachButton
          title={t('purchase.askCoach')}
          questions={purchaseQuestions('new', {
            name,
            priceCents: price,
            month: month ?? undefined,
            pay: pay ?? undefined,
            plan: pay ? plan : undefined,
            rateTyped: rate.trim() !== '',
          })}
        />
      }
      footer={
        <>
          {error ? (
            <AppText
              color="overInk"
              align="center"
              accessibilityLiveRegion="polite"
              style={styles.footerNote}
            >
              {error}
            </AppText>
          ) : null}
          <Button label={t('purchase.canWe')} onPress={next} />
        </>
      }
    >
      <NavHeader
        title={t('purchase.stepOne')}
        left={{ label: t('common.cancel'), onPress: () => goBack('/') }}
      />
      <Rise order={0}>
        <View style={styles.intro}>
          <AppText variant="h1" accessibilityRole="header">
            {t('purchase.planning')}
          </AppText>
          <AppText color="inkMuted">{t('purchase.checkReal')}</AppText>
        </View>
      </Rise>

      <Rise order={1}>
        <View style={styles.field}>
          <AppText variant="label" color="inkMuted">
            {t('purchase.whatItIs')}
          </AppText>
          <PickTiles
            tiles={purchaseKinds().map((k) => ({
              id: k.kind,
              label: k.label,
              icon: { icon: KIND_ICONS[k.kind], type: 'expense', size: 'large' },
            }))}
            selectedId={kind ?? undefined}
            onPick={(id) => pickKind(id as PurchaseKind)}
            missing={error === t('purchase.pickKind')}
            accessibilityLabel={t('purchase.whatItIs')}
          />
        </View>
      </Rise>

      <TextField
        label={t('purchase.name')}
        placeholder={t('purchase.nameExample')}
        value={name}
        error={error === t('purchase.noName')}
        maxLength={60}
        onChangeText={(text) => {
          setName(text);
          setError(null);
        }}
      />
      <View style={styles.field}>
        <AppText variant="label" color="inkMuted">
          {t('purchase.price')}
        </AppText>
        <MoneyInput
          size="field"
          placeholder={1800000}
          cents={price}
          error={error === t('purchase.noPrice')}
          onChange={(cents) => {
            setPrice(cents);
            setError(null);
          }}
          accessibilityLabel={t('purchase.price')}
        />
      </View>
      <View style={styles.field}>
        <MonthField
          label={t('purchase.when')}
          value={month}
          error={error === t('purchase.noMonth')}
          min={addMonthsToKey(currentMonth, 1)}
          max={addMonthsToKey(currentMonth, MAX_MONTHS)}
          onChange={(value) => {
            setMonth(value);
            setError(null);
          }}
        />
      </View>

      <AppText variant="h2" accessibilityRole="header">
        {t('purchase.howPay')}
      </AppText>
      <MissingBox missing={error === t('purchase.noPay')}>
        <GlassSwitch
          options={payOptions()}
          value={pay}
          onChange={(value) => {
            setPay(value);
            setError(null);
          }}
          accessibilityLabel={t('purchase.howPay')}
        />
      </MissingBox>
      {pay ? (
        <AppText variant="caption" color="inkMuted">
          {pay === 'cash'
            ? t('purchase.cashNote')
            : pay === 'loan'
              ? t('purchase.loanNote')
              : t('purchase.mixNote')}
        </AppText>
      ) : null}

      {pay === 'cash' || pay === 'mix' ? (
        <View style={styles.field}>
          <MonthField
            label={t('purchase.startSaving')}
            value={start}
            placeholder={t('components.pickMonth')}
            error={error === t('purchase.noStart') || error === t('purchase.startAfterWhen')}
            min={currentMonth}
            max={month ?? addMonthsToKey(currentMonth, MAX_MONTHS)}
            onChange={(value) => {
              setStart(value);
              setError(null);
            }}
          />
        </View>
      ) : null}

      {borrowing ? (
        <Card style={styles.loan}>
          {pay === 'mix' ? (
            <View style={styles.field}>
              <AppText variant="label" color="inkMuted">
                {t('purchase.down')}
              </AppText>
              <MoneyInput
                size="field"
                placeholder={600000}
                cents={down}
                error={error === t('purchase.noDown') || error === t('purchase.downAll')}
                onChange={(cents) => {
                  setDown(cents);
                  setError(null);
                }}
                accessibilityLabel={t('purchase.down')}
              />
            </View>
          ) : null}
          <View style={styles.row}>
            <AppText color="inkMuted" style={styles.flex}>
              {t('purchase.loanLine')}
            </AppText>
            <AppText variant="bodyStrong">
              {formatMoney(numbers.loanCents, { whole: true })}
            </AppText>
          </View>
          <TextField
            label={t('purchase.rate')}
            value={rate}
            placeholder={t('purchase.rateExample', {
              rate: rateText(loanDefaults(kind ?? 'car').apr),
            })}
            error={error === t('purchase.badRate') || error === t('purchase.noRate')}
            keyboardType="decimal-pad"
            maxLength={6}
            onChangeText={(text) => {
              setRate(text);
              setError(null);
            }}
          />
          <View style={styles.field}>
            <AppText variant="label" color="inkMuted">
              {t('purchase.length')}
            </AppText>
            <GlassSwitch
              options={termChoices(kind ?? 'other').map((months) => ({
                value: String(months),
                label: termLabel(months),
              }))}
              value={customTerm !== null ? null : String(term)}
              onChange={(value) => {
                setError(null);
                setCustomTerm(null);
                setTerm(Number(value));
              }}
              accessibilityLabel={t('notify.length')}
            />
            {customTerm === null ? (
              <Button
                variant="text"
                label={t('purchase.otherLength')}
                onPress={() => {
                  setError(null);
                  setCustomTerm('');
                }}
                style={styles.otherLength}
              />
            ) : null}
          </View>
          {customTerm !== null ? (
            <TextField
              label={t('purchase.lengthMonths')}
              value={customTerm}
              placeholder={t('purchase.lengthExample')}
              error={error === t('purchase.noTerm', { max: MAX_TERM_MONTHS })}
              keyboardType="number-pad"
              maxLength={3}
              onChangeText={(text) => {
                setCustomTerm(text.replace(/[^0-9]/g, ''));
                setError(null);
              }}
            />
          ) : null}
          {numbers.paymentCents > 0 ? (
            <View style={styles.tip}>
              <Calculator
                size={sizes.iconSmall}
                color={colors.evergreen}
                strokeWidth={sizes.iconStroke}
              />
              <AppText variant="caption" color="inkMuted" style={styles.flex}>
                {t('purchase.usesCalculator', {
                  amount: formatMoney(numbers.paymentCents, { whole: true }),
                })}
              </AppText>
            </View>
          ) : null}
        </Card>
      ) : null}

      {kind && option.runningLabel ? (
        <View style={styles.field}>
          <AppText variant="label" color="inkMuted">
            {t('purchase.runningMonth', { what: option.runningLabel })}
          </AppText>
          <MoneyInput
            size="field"
            placeholder={6000}
            cents={running}
            onChange={setRunning}
            accessibilityLabel={t('purchase.runningLabel', { what: option.runningLabel })}
          />
        </View>
      ) : null}

      {kind === 'home' ? (
        <View style={styles.field}>
          <AppText variant="label" color="inkMuted">
            {t('purchase.freedLabel')}
          </AppText>
          <MoneyInput
            size="field"
            placeholder={100000}
            cents={freed}
            error={error === t('purchase.noFreed')}
            onChange={(cents) => {
              setFreed(cents);
              setError(null);
            }}
            accessibilityLabel={t('purchase.freedLabel')}
          />
          <AppText variant="caption" color="inkMuted">
            {t('purchase.freedHint')}
          </AppText>
        </View>
      ) : null}

      {kind && month && preview.length > 0 ? (
        <Rise order={0}>
          <Card style={styles.preview}>
            <View style={styles.previewTop}>
              <CategoryIcon icon={KIND_ICONS[kind]} type="expense" size="large" />
              <View style={styles.flex}>
                <AppText variant="caption" color="inkMuted">
                  {t('purchase.previewTitle')}
                </AppText>
                <AppText variant="bodyStrong">{name.trim() || option.label}</AppText>
                <AppText variant="caption" color="inkMuted">
                  {t('purchase.previewWhen', {
                    price: formatMoney(plan.priceCents, { whole: true }),
                    month: formatMonth(month, 'MMM yyyy'),
                  })}
                </AppText>
              </View>
            </View>
            {preview.map((line) => {
              const { icon: Icon, color } = LINE_ICONS[line.kind];
              return (
                <View key={line.kind} style={styles.previewLine}>
                  <Icon size={sizes.iconSmall} color={color} strokeWidth={sizes.iconStroke} />
                  <AppText style={styles.flex}>{line.text}</AppText>
                </View>
              );
            })}
          </Card>
        </Rise>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  // A message by the floating button: on its own white card, so the page under it doesn't show through.
  footerNote: {
    alignSelf: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    overflow: 'hidden',
  },
  intro: { gap: space.xs },
  preview: { gap: space.sm, borderColor: colors.evergreen, borderWidth: 1 },
  previewTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingBottom: space.xs,
  },
  previewLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: space.sm,
  },
  field: { gap: space.sm },
  otherLength: { alignSelf: 'flex-start' },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  loan: { gap: space.md },
  tip: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
