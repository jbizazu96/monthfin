import { router } from 'expo-router';
import { Calculator, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  Chip,
  IconButton,
  MoneyInput,
  NavHeader,
  Screen,
  SegmentedControl,
  TextField,
} from '@/components';
import { termLabel } from '@/features/loan/logic';
import { createGoal, reportWriteError } from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import {
  addMonthsToKey,
  formatMoney,
  formatMonth,
  monthlyToSave,
  monthsBetween,
  monthsToSave,
  toMonthKey,
} from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import type { Cents, PurchaseKind, PurchasePay, PurchasePlan } from '@/types';

import {
  draftToParams,
  loanDefaults,
  PAY_OPTIONS,
  PURCHASE_KINDS,
  purchaseKind,
  purchaseNumbers,
  termChoices,
  type PurchaseDraft,
} from './logic';

/** "When" goes up to 10 years out. */
const MAX_MONTHS = 120;
/** The month suggested at first: six months from now. */
const FIRST_MONTHS = 6;

/**
 * Big purchase planner, step 1 (design: MonthFin-big-purchase-and-debt-payoff.pdf, A1):
 * what it is, the price, when, and how they'll pay. "Can we afford it?" checks it against
 * their real months on the next screen; nothing is saved until the end.
 */
export function NewPurchaseScreen() {
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const today = useToday();
  const currentMonth = toMonthKey(new Date());

  const [kind, setKind] = useState<PurchaseKind>('car');
  const [name, setName] = useState(purchaseKind('car').defaultName);
  const [price, setPrice] = useState<Cents | null>(null);
  const [month, setMonth] = useState(addMonthsToKey(currentMonth, FIRST_MONTHS));
  const [pay, setPay] = useState<PurchasePay>('cash');
  const [down, setDown] = useState<Cents | null>(null);
  const [rate, setRate] = useState(String(loanDefaults('car').apr));
  const [term, setTerm] = useState(loanDefaults('car').termMonths);
  const [running, setRunning] = useState<Cents | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [startMonth] = useState(month);

  const option = purchaseKind(kind);
  const borrowing = pay !== 'cash';
  const rateNumber = Number(rate.replace(',', '.'));
  const plan: PurchasePlan = {
    kind,
    priceCents: price ?? 0,
    pay,
    downPaymentCents: pay === 'mix' ? (down ?? 0) : 0,
    rateBps: Number.isFinite(rateNumber) ? Math.round(rateNumber * 100) : 0,
    termMonths: borrowing ? term : 0,
    runningCents: running ?? 0,
  };
  const numbers = purchaseNumbers(plan);
  const months = monthsBetween(currentMonth, month);

  /** Show what's missing; always null. */
  function fail(message: string): null {
    setError(message);
    return null;
  }

  /** The draft, or null with the reason shown. */
  function read(): PurchaseDraft | null {
    if (!name.trim()) return fail('Give it a name.');
    if (!price || price <= 0) return fail('What does it cost?');
    if (pay === 'mix' && (!down || down <= 0)) return fail('How much will you put down?');
    if (pay === 'mix' && (down ?? 0) >= price)
      return fail('The down payment is the whole price. Pick Cash.');
    if (borrowing && (!Number.isFinite(rateNumber) || rateNumber < 0 || rateNumber > 100)) {
      return fail('The rate should be a number like 6.9.');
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
    (price !== null || kind !== 'car' || name !== option.defaultName || month !== startMonth);
  useUnsavedChanges(dirty, write, {
    title: 'Save this plan?',
    message: 'YES saves it as a savings goal. NO lets it go.',
  });

  function next() {
    const draft = read();
    if (!draft) return;
    router.push({ pathname: '/purchase/check', params: draftToParams(draft) });
  }

  function pickKind(next: PurchaseKind) {
    // Keep a name they typed; replace one we filled in.
    const isDefault = PURCHASE_KINDS.some((k) => k.defaultName === name) || !name.trim();
    if (isDefault) setName(purchaseKind(next).defaultName);
    const loan = loanDefaults(next);
    setRate(String(loan.apr));
    setTerm(loan.termMonths);
    setKind(next);
    setError(null);
  }

  if (!session) return null;

  return (
    <Screen
      footer={
        <>
          {error ? (
            <AppText color="amberInk" align="center" accessibilityLiveRegion="polite">
              {error}
            </AppText>
          ) : null}
          <Button label="Can we afford it?" onPress={next} />
        </>
      }
    >
      <NavHeader title="Step 1 of 2" left={{ label: 'Cancel', onPress: () => goBack('/') }} />
      <View style={styles.intro}>
        <AppText variant="h1" accessibilityRole="header">
          What are you planning?
        </AppText>
        <AppText color="inkMuted">We’ll check it against your real months.</AppText>
      </View>

      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="What it is">
        {PURCHASE_KINDS.map((k) => (
          <Chip
            key={k.kind}
            label={k.label}
            selected={k.kind === kind}
            onPress={() => pickKind(k.kind)}
          />
        ))}
      </View>

      <TextField
        label="Name"
        placeholder="e.g. Family car"
        value={name}
        maxLength={60}
        onChangeText={(text) => {
          setName(text);
          setError(null);
        }}
      />
      <View style={styles.field}>
        <AppText variant="label" color="inkMuted">
          Price
        </AppText>
        <MoneyInput
          size="field"
          placeholder="$18,000"
          cents={price}
          onChange={(cents) => {
            setPrice(cents);
            setError(null);
          }}
          accessibilityLabel="Price"
        />
      </View>
      <View style={styles.field}>
        <AppText variant="label" color="inkMuted">
          When
        </AppText>
        <View style={styles.monthBox}>
          <IconButton
            accessibilityLabel="One month earlier"
            onPress={() => months > 1 && setMonth(addMonthsToKey(month, -1))}
            icon={
              <ChevronLeft
                size={sizes.iconSmall}
                color={colors.ink}
                strokeWidth={sizes.iconStroke}
              />
            }
          />
          <AppText style={styles.flex} align="center" accessibilityLiveRegion="polite">
            {formatMonth(month)}
          </AppText>
          <IconButton
            accessibilityLabel="One month later"
            onPress={() => months < MAX_MONTHS && setMonth(addMonthsToKey(month, 1))}
            icon={
              <ChevronRight
                size={sizes.iconSmall}
                color={colors.ink}
                strokeWidth={sizes.iconStroke}
              />
            }
          />
        </View>
      </View>

      <AppText variant="h2" accessibilityRole="header">
        How will you pay?
      </AppText>
      <SegmentedControl
        options={PAY_OPTIONS}
        value={pay}
        onChange={(value) => {
          setPay(value);
          setError(null);
        }}
        accessibilityLabel="How will you pay?"
      />
      <AppText variant="caption" color="inkMuted">
        {pay === 'cash'
          ? 'Save the whole price first. No payment after.'
          : pay === 'loan'
            ? 'Borrow the whole price. Nothing to save first, just a monthly payment.'
            : 'Save a down payment, borrow the rest.'}
      </AppText>

      {borrowing ? (
        <Card style={styles.loan}>
          {pay === 'mix' ? (
            <View style={styles.field}>
              <AppText variant="label" color="inkMuted">
                Down payment
              </AppText>
              <MoneyInput
                size="field"
                placeholder="$6,000"
                cents={down}
                onChange={(cents) => {
                  setDown(cents);
                  setError(null);
                }}
                accessibilityLabel="Down payment"
              />
            </View>
          ) : null}
          <View style={styles.row}>
            <AppText color="inkMuted" style={styles.flex}>
              Loan
            </AppText>
            <AppText variant="bodyStrong">
              {formatMoney(numbers.loanCents, { whole: true })}
            </AppText>
          </View>
          <TextField
            label="Rate (% a year)"
            value={rate}
            keyboardType="decimal-pad"
            maxLength={6}
            onChangeText={(text) => {
              setRate(text);
              setError(null);
            }}
          />
          <View style={styles.field}>
            <AppText variant="label" color="inkMuted">
              Length
            </AppText>
            <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Length">
              {termChoices(kind).map((months) => (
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
                Uses your Loan calculator: about{' '}
                <AppText variant="label">
                  {formatMoney(numbers.paymentCents, { whole: true })} a month
                </AppText>
              </AppText>
            </View>
          ) : null}
        </Card>
      ) : null}

      {option.runningLabel ? (
        <View style={styles.field}>
          <AppText variant="label" color="inkMuted">
            {option.runningLabel} a month, after (optional)
          </AppText>
          <MoneyInput
            size="field"
            placeholder="$60"
            cents={running}
            onChange={setRunning}
            accessibilityLabel={`${option.runningLabel} a month`}
          />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  field: { gap: space.sm },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  loan: { gap: space.md },
  tip: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  monthBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: space.xs,
  },
});
