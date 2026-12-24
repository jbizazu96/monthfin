import { router } from 'expo-router';
import {
  Car,
  GraduationCap,
  House,
  Info,
  Shapes,
  Wallet,
  type LucideIcon,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AppText,
  Button,
  Card,
  Money,
  MoneyInput,
  NavHeader,
  OptionField,
  Screen,
  TextField,
} from '@/components';
// Its own import: the animation library would load in every test that uses the components.
import { GlassSwitch } from '@/components/GlassSwitch';
import { AskCoachButton } from '@/features/coach/AskCoachButton';
import { decimalMark, formatMoney } from '@/lib/money';
import { colors, radius, screenPadding, sizes, space } from '@/theme';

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

const LOAN_ICONS: Record<LoanKind, LucideIcon> = {
  car: Car,
  home: House,
  personal: Wallet,
  student: GraduationCap,
  other: Shapes,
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

  // Any change makes the old answer out of date until Calculate is pressed again.
  function change(changes: Partial<LoanForm>) {
    setForm({ ...form, ...changes });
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

      <OptionField
        label={t('loan.type')}
        value={typePicked ? form.kind : null}
        placeholder={t('loan.pickType').replace(/\.$/, '')}
        error={missing === 'type'}
        options={loanTypes().map((option) => ({
          value: option.kind,
          label: option.label,
          icon: LOAN_ICONS[option.kind],
        }))}
        onChange={(kind) => {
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
        }}
      />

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

      <TextField
        label={t('loan.rate')}
        placeholder={t('loan.rateExample', { rate: type.rateExample.replace('.', decimalMark()) })}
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

      <Card tone="mint" style={styles.tip}>
        <Info size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
        <AppText variant="caption" style={styles.flex}>
          {type.tip}
        </AppText>
      </Card>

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
        {result ? <ResultSheet result={result} onClose={() => setResult(null)} /> : null}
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
            <AppText variant="caption" color="onGreenMuted">
              {t('loan.monthly')}
            </AppText>
            <Money cents={result.monthlyTotalCents} variant="display" color="white" />
            {input.taxCents > 0 ? (
              <AppText variant="caption" color="onGreenMuted">
                {t('loan.withTax', {
                  loan: formatMoney(plan.paymentCents),
                  tax: formatMoney(input.taxCents),
                })}
              </AppText>
            ) : null}
            <View style={styles.stats}>
              <Stat label={t('loan.borrowed')} cents={input.principalCents} />
              <Stat label={t('loan.interest')} cents={plan.totalInterestCents} />
              <Stat label={t('loan.totalPaid')} cents={plan.totalPaidCents} />
            </View>
          </Card>

          {extra ? (
            <Card tone="mint">
              <AppText>{extra}</AppText>
            </Card>
          ) : null}

          <Card style={styles.math}>
            <AppText variant="h2" accessibilityRole="header">
              {t('loan.how')}
            </AppText>
            {mathLines(result).map((line) => (
              <View key={line.label} style={styles.mathLine}>
                <AppText variant="label" color="inkMuted">
                  {line.label}
                </AppText>
                <AppText>{line.value}</AppText>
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
  tip: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  flex: { flex: 1 },
  answer: { gap: space.sm },
  stats: { flexDirection: 'row', marginTop: space.xs, gap: space.sm },
  stat: { flex: 1, gap: 2 },
  math: { gap: space.md },
  mathLine: { gap: 2 },
});
