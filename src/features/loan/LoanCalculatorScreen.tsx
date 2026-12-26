import { router } from 'expo-router';
import { Info, TrendingDown } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AppText,
  Button,
  Card,
  Money,
  MoneyInput,
  NavHeader,
  Screen,
  TextField,
  usePageTop,
} from '@/components';
import { colorKeyFor, type IconKey } from '@/components/iconKeys';
// Its own import: the animation library would load in every test that uses the components.
import { GlassSwitch } from '@/components/GlassSwitch';
import { PickTiles } from '@/features/add/PickTiles';
import { AskCoachButton } from '@/features/coach/AskCoachButton';
import { CountUpMoney } from '@/features/home/CountUpMoney';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { decimalMark, formatMoney } from '@/lib/money';
import { categoryColors, colors, radius, screenPadding, sizes, space } from '@/theme';

import {
  calculateLoan,
  extraLine,
  loanTypes,
  loanType,
  mathLines,
  readLoanForm,
  type LoanField,
  termLabel,
  type LoanForm,
  type LoanKind,
  type LoanResult,
  loanQuestions,
} from './logic';
import { t, useT } from '@/lib/i18n';
import { NoRevealProvider } from '@/components/revealMissing';

/** Each type's round icon (and so its color, as on Quick add's tiles). */
const LOAN_ICONS: Record<LoanKind, IconKey> = {
  car: 'car',
  home: 'house',
  personal: 'wallet',
  student: 'graduation-cap',
  other: 'shapes',
};

function startForm(kind: LoanKind): LoanForm {
  return {
    kind,
    amountCents: null,
    downCents: null,
    rate: '',
    // No length picked for them (Josue's rule): they type it or tap a chip.
    months: '',
    taxCents: null,
    extraCents: null,
  };
}

/**
 * Loan calculator (from Home): the monthly payment for a loan, how it's figured, and what
 * paying extra would save. Nothing is saved, so closing never asks.
 */
export function LoanCalculatorScreen() {
  useT();
  // Before a type is picked the form shows with general labels (Other) and no length chosen.
  const [form, setForm] = useState<LoanForm>(() => ({ ...startForm('other'), months: '' }));
  const [result, setResult] = useState<LoanResult | null>(null);
  // The last answer, kept after its popup closes for the Ask Coach questions; cleared by changes.
  const [lastResult, setLastResult] = useState<LoanResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The box the message is about ('type' for the type of loan): outlined in red.
  const [missing, setMissing] = useState<LoanField | 'type' | null>(null);
  // Nothing is picked for them (Josue's rule); the labels follow the type once it's picked.
  const [typePicked, setTypePicked] = useState(false);
  const type = loanType(form.kind);
  // A soft wash in the picked type's color behind the top of the page.
  const wash = typePicked
    ? categoryColors[colorKeyFor({ icon: LOAN_ICONS[form.kind], type: 'expense' })].bg
    : colors.mintWash;

  // Any change makes the old answer out of date until Calculate is pressed again.
  function change(changes: Partial<LoanForm>) {
    setForm({ ...form, ...changes });
    setResult(null);
    setLastResult(null);
    setError(null);
    setMissing(null);
  }

  function pickKind(kind: LoanKind) {
    // A new type starts empty.
    if (!typePicked) {
      // The first pick keeps what they typed.
      setTypePicked(true);
      setForm({ ...form, kind, downCents: null, taxCents: null });
      setError(null);
      setMissing(null);
      return;
    }
    if (kind === form.kind) return;
    setForm(startForm(kind));
    setResult(null);
    setLastResult(null);
    setError(null);
    setMissing(null);
  }

  function calculate() {
    if (!typePicked) {
      setError(t('loan.pickType'));
      setMissing('type');
      return;
    }
    const read = readLoanForm(form);
    if ('error' in read) {
      setError(read.error);
      setMissing(read.field);
      setResult(null);
      return;
    }
    setError(null);
    const answer = calculateLoan(read.input);
    setResult(answer);
    setLastResult(answer);
  }

  return (
    <Screen
      floatFooter
      backdrop={<WashBackdrop color={wash} />}
      floating={
        <AskCoachButton
          title={t('loan.askCoach')}
          questions={loanQuestions(typePicked ? form.kind : null, lastResult)}
        />
      }
      footer={<Button label={t('loan.calculate')} onPress={calculate} />}
    >
      <NavHeader
        title={t('loan.title')}
        left={{ label: t('loan.close'), onPress: () => router.back() }}
      />

      <Rise order={0}>
        <View style={styles.field}>
          <AppText variant="label" color="inkMuted">
            {t('loan.type')}
          </AppText>
          <PickTiles
            tiles={loanTypes().map((option) => ({
              id: option.kind,
              label: option.label,
              icon: { icon: LOAN_ICONS[option.kind], type: 'expense', size: 'large' },
            }))}
            selectedId={typePicked ? form.kind : undefined}
            missing={missing === 'type'}
            accessibilityLabel={t('loan.type')}
            onPick={(id) => pickKind(id as LoanKind)}
          />
        </View>
      </Rise>

      <Rise order={1}>
        <View style={styles.group}>
          <Field label={type.amountLabel}>
            <MoneyInput
              size="field"
              cents={form.amountCents}
              placeholder={type.amountExample}
              onChange={(amountCents) => change({ amountCents })}
              error={missing === 'amount'}
              accessibilityLabel={type.amountLabel}
            />
          </Field>

          {type.downPayment ? (
            <Field label={t('loan.down')}>
              <MoneyInput
                size="field"
                cents={form.downCents}
                placeholder={form.kind === 'home' ? 7000000 : 500000}
                onChange={(downCents) => change({ downCents })}
                error={missing === 'down'}
                accessibilityLabel={t('loan.downLabel')}
              />
            </Field>
          ) : null}
        </View>
      </Rise>

      <Rise order={2}>
        <View style={styles.group}>
          <TextField
            label={t('loan.rate')}
            placeholder={t('loan.rateExample', {
              rate: type.rateExample.replace('.', decimalMark()),
            })}
            value={form.rate}
            onChangeText={(rate) => change({ rate })}
            error={missing === 'rate'}
            keyboardType="decimal-pad"
            inputMode="decimal"
            maxLength={6}
            hint={t('loan.rateHint')}
          />

          <View style={styles.section}>
            <TextField
              label={t('loan.count')}
              value={form.months}
              placeholder={t('loan.monthsExample', { count: type.terms[type.terms.length - 1] })}
              onChangeText={(months) => change({ months: months.replace(/[^0-9]/g, '') })}
              error={missing === 'months'}
              keyboardType="number-pad"
              inputMode="numeric"
              maxLength={3}
            />
            {/* The usual lengths, shortest first; nothing is picked until tapped or typed. */}
            <GlassSwitch
              options={[...type.terms]
                .sort((x, y) => x - y)
                .map((months) => ({ value: String(months), label: termLabel(months) }))}
              value={type.terms.some((m) => String(m) === form.months) ? form.months : null}
              onChange={(months) => change({ months })}
              accessibilityLabel={t('loan.usualLengths')}
            />
          </View>
        </View>
      </Rise>

      <Rise order={3}>
        <View style={styles.group}>
          {type.taxAndInsurance ? (
            <Field label={t('loan.tax')}>
              <MoneyInput
                size="field"
                cents={form.taxCents}
                placeholder={45000}
                onChange={(taxCents) => change({ taxCents })}
                accessibilityLabel={t('loan.taxLabel')}
              />
            </Field>
          ) : null}

          <Field label={t('loan.extra')}>
            <MoneyInput
              size="field"
              cents={form.extraCents}
              placeholder={10000}
              onChange={(extraCents) => change({ extraCents })}
              accessibilityLabel={t('loan.extraLabel')}
            />
          </Field>
        </View>
      </Rise>

      {typePicked ? (
        <Rise order={4}>
          <Card tone="mint" style={styles.tip}>
            <View style={styles.tipIcon}>
              <Info
                size={sizes.iconSmall}
                color={colors.evergreen}
                strokeWidth={sizes.iconStroke}
              />
            </View>
            <AppText variant="caption" style={styles.flex}>
              {type.tip}
            </AppText>
          </Card>
        </Rise>
      ) : null}

      {error ? (
        <AppText color="overInk" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}

      {/* The answer comes up as a popup over the form; Done goes back to the form as typed. */}
      <Modal
        visible={result !== null}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setResult(null)}
      >
        <NoRevealProvider value={null}>
          {result ? <ResultSheet result={result} onClose={() => setResult(null)} /> : null}
        </NoRevealProvider>
      </Modal>
    </Screen>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <AppText variant="label" color="inkMuted">
        {label}
      </AppText>
      {children}
    </View>
  );
}

function ResultSheet({ result, onClose }: { result: LoanResult; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const pageTop = usePageTop();
  // However it closes (Done, Android back), the form comes back at the top (Josue's rule), so
  // Close is right there.
  useEffect(() => pageTop, [pageTop]);
  const { plan, input } = result;
  const extra = extraLine(result);
  return (
    <View style={styles.scrim}>
      <View
        style={[styles.sheet, { paddingBottom: insets.bottom + space.lg }]}
        accessibilityViewIsModal
      >
        <AppText variant="h2" accessibilityRole="header">
          {loanType(input.kind).yourLoan}
        </AppText>
        <ScrollView contentContainerStyle={styles.section} showsVerticalScrollIndicator={false}>
          <Card tone="green" style={styles.answer}>
            <HeroGradient />
            <AppText variant="caption" color="onGreenMuted">
              {t('loan.monthly')}
            </AppText>
            <CountUpMoney cents={result.monthlyTotalCents} variant="display" color="white" />
            {input.taxCents > 0 ? (
              <AppText variant="caption" color="onGreenMuted">
                {t('loan.withTax', {
                  loan: formatMoney(plan.paymentCents),
                  tax: formatMoney(input.taxCents),
                })}
              </AppText>
            ) : null}
            <SplitBar borrowed={input.principalCents} interest={plan.totalInterestCents} />
            <View style={styles.stats}>
              <Stat label={t('loan.borrowed')} cents={input.principalCents} />
              <Stat label={t('loan.interest')} cents={plan.totalInterestCents} />
              <Stat label={t('loan.totalPaid')} cents={plan.totalPaidCents} />
            </View>
          </Card>

          {extra ? (
            <Card tone="mint" style={styles.tip}>
              <View style={styles.tipIcon}>
                <TrendingDown
                  size={sizes.iconSmall}
                  color={colors.evergreen}
                  strokeWidth={sizes.iconStroke}
                />
              </View>
              <AppText style={styles.flex}>{extra}</AppText>
            </Card>
          ) : null}

          <Card style={styles.math}>
            <AppText variant="h2" accessibilityRole="header">
              {t('loan.how')}
            </AppText>
            {mathLines(result).map((line, i) => (
              <View key={line.label} style={styles.mathRow}>
                <View style={styles.mathNumber} importantForAccessibility="no-hide-descendants">
                  <AppText variant="label" color="evergreen">
                    {i + 1}
                  </AppText>
                </View>
                <View style={styles.mathLine}>
                  <AppText variant="label" color="inkMuted">
                    {line.label}
                  </AppText>
                  <AppText>{line.value}</AppText>
                </View>
              </View>
            ))}
            <AppText variant="caption" color="inkMuted">
              {t('loan.howNote')}
            </AppText>
          </Card>
        </ScrollView>
        <Button label={t('loan.done')} onPress={onClose} />
      </View>
    </View>
  );
}

/** What the loan costs in all: the amount borrowed (light green) and the interest (harvest). */
function SplitBar({ borrowed, interest }: { borrowed: number; interest: number }) {
  const total = borrowed + interest;
  const interestShare = total > 0 ? interest / total : 0;
  return (
    <View style={styles.split} importantForAccessibility="no-hide-descendants">
      <View style={styles.splitBar}>
        <View style={[styles.splitBorrowed, { flex: 1 - interestShare }]} />
        {interest > 0 ? <View style={[styles.splitInterest, { flex: interestShare }]} /> : null}
      </View>
      <View style={styles.splitLegend}>
        <Legend color={colors.onGreenMuted} label={t('loan.borrowed')} />
        <Legend
          color={colors.harvest}
          label={t('loan.interestShare', { percent: Math.round(interestShare * 100) })}
        />
      </View>
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <AppText variant="small" color="onGreenMuted">
        {label}
      </AppText>
    </View>
  );
}

function Stat({ label, cents }: { label: string; cents: number }) {
  return (
    <View style={styles.stat}>
      <AppText variant="small" color="onGreenMuted">
        {label}
      </AppText>
      <Money cents={cents} whole color="white" variant="bodyStrong" />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  sheet: {
    maxHeight: '92%',
    backgroundColor: colors.linen,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    padding: screenPadding,
    paddingTop: space.xl,
    gap: space.md,
  },
  field: { gap: space.xs + 2 },
  group: { gap: space.lg },
  tip: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
  tipIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  split: { gap: space.xs, marginTop: space.xs },
  splitBar: {
    flexDirection: 'row',
    height: 10,
    borderRadius: radius.pill,
    overflow: 'hidden',
    gap: 2,
  },
  splitBorrowed: { backgroundColor: colors.onGreenMuted },
  splitInterest: { backgroundColor: colors.harvest },
  splitLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  legendDot: { width: 10, height: 10, borderRadius: 3 },
  mathRow: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  mathNumber: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.mintWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: { flex: 1 },
  answer: { gap: space.sm },
  stats: { flexDirection: 'row', marginTop: space.xs, gap: space.sm },
  stat: { flex: 1, gap: 2 },
  math: { gap: space.md },
  mathLine: { flex: 1, gap: 2 },
});
