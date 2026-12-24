import { router } from 'expo-router';
import { Calculator, Car, Hammer, Plane, Shapes, Sofa, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  Chip,
  MoneyInput,
  MonthField,
  NavHeader,
  OptionField,
  Screen,
  TextField,
} from '@/components';
// Its own import: the animation library would load in every test that uses the components.
import { GlassSwitch } from '@/components/GlassSwitch';
import { termLabel } from '@/features/loan/logic';
import { createGoal, reportWriteError } from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import {
  addMonthsToKey,
  decimalMark,
  formatMoney,
  monthlyToSave,
  monthsToSave,
  toMonthKey,
} from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { AskCoachButton } from '@/features/coach/AskCoachButton';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import type { Cents, PurchaseKind, PurchasePay, PurchasePlan } from '@/types';

import {
  draftToParams,
  loanDefaults,
  payOptions,
  purchaseKinds,
  purchaseKind,
  purchaseNumbers,
  termChoices,
  type PurchaseDraft,
  purchaseQuestions,
} from './logic';
import { t, useT } from '@/lib/i18n';

const KIND_ICONS: Record<PurchaseKind, LucideIcon> = {
  car: Car,
  home_repair: Hammer,
  trip: Plane,
  furniture: Sofa,
  other: Shapes,
};

/** "When" goes up to 10 years out. */
const MAX_MONTHS = 120;
/** The month suggested at first: six months from now. */
const FIRST_MONTHS = 6;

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
  const [month, setMonth] = useState(addMonthsToKey(currentMonth, FIRST_MONTHS));
  const [pay, setPay] = useState<PurchasePay>('cash');
  const [down, setDown] = useState<Cents | null>(null);
  // Empty until typed (Josue's rule); the box shows a usual rate for the kind as an example.
  const [rate, setRate] = useState('');
  const [term, setTerm] = useState(loanDefaults('car').termMonths);
  const [running, setRunning] = useState<Cents | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [startMonth] = useState(month);

  const option = purchaseKind(kind ?? 'other');
  const borrowing = pay !== 'cash';
  const rateNumber = Number(rate.replace(',', '.'));
  const plan: PurchasePlan = {
    kind: kind ?? 'other',
    priceCents: price ?? 0,
    pay,
    downPaymentCents: pay === 'mix' ? (down ?? 0) : 0,
    rateBps: Number.isFinite(rateNumber) ? Math.round(rateNumber * 100) : 0,
    termMonths: borrowing ? term : 0,
    runningCents: running ?? 0,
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
    if (pay === 'mix' && (!down || down <= 0)) return fail(t('purchase.noDown'));
    if (pay === 'mix' && (down ?? 0) >= price) return fail(t('purchase.downAll'));
    if (borrowing && !rate.trim()) return fail(t('purchase.noRate'));
    if (borrowing && (!Number.isFinite(rateNumber) || rateNumber < 0 || rateNumber > 100)) {
      return fail(t('purchase.badRate'));
    }
    return { name: name.trim().slice(0, 60), month, plan };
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
        monthlyCents: monthlyToSave(saveCents, monthsToSave(currentMonth, draft.month)),
        purchase: draft.plan,
      },
      today,
    ).catch(reportWriteError('createGoal'));
    return true;
  }

  // A full loan has nothing to save toward, so there is nothing to keep when leaving.
  const dirty =
    pay !== 'loan' &&
    (price !== null || kind !== null || name.trim() !== '' || month !== startMonth);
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
    setKind(next);
    setError(null);
  }

  if (!session) return null;

  return (
    <Screen
      floatFooter
      floating={
        <AskCoachButton
          title={t('purchase.askCoach')}
          questions={purchaseQuestions('new', { name, priceCents: price, month, pay })}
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
      <View style={styles.intro}>
        <AppText variant="h1" accessibilityRole="header">
          {t('purchase.planning')}
        </AppText>
        <AppText color="inkMuted">{t('purchase.checkReal')}</AppText>
      </View>

      <OptionField
        label={t('purchase.whatItIs')}
        value={kind}
        placeholder={t('purchase.pickWhat')}
        error={error === t('purchase.pickKind')}
        options={purchaseKinds().map((k) => ({
          value: k.kind,
          label: k.label,
          icon: KIND_ICONS[k.kind],
        }))}
        onChange={pickKind}
      />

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
          min={addMonthsToKey(currentMonth, 1)}
          max={addMonthsToKey(currentMonth, MAX_MONTHS)}
          onChange={setMonth}
        />
      </View>

      <AppText variant="h2" accessibilityRole="header">
        {t('purchase.howPay')}
      </AppText>
      <GlassSwitch
        options={payOptions()}
        value={pay}
        onChange={(value) => {
          setPay(value);
          setError(null);
        }}
        accessibilityLabel={t('purchase.howPay')}
      />
      <AppText variant="caption" color="inkMuted">
        {pay === 'cash'
          ? t('purchase.cashNote')
          : pay === 'loan'
            ? t('purchase.loanNote')
            : t('purchase.mixNote')}
      </AppText>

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
            <View
              style={styles.chips}
              accessibilityRole="radiogroup"
              accessibilityLabel={t('notify.length')}
            >
              {termChoices(kind ?? 'other').map((months) => (
                <Chip
                  key={months}
                  label={termLabel(months)}
                  selected={months === term}
                  onPress={() => setTerm(months)}
                />
              ))}
            </View>
          </View>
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  field: { gap: space.sm },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  loan: { gap: space.md },
  tip: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
