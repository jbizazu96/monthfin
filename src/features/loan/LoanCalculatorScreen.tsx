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
  Chip,
  Money,
  MoneyInput,
  NavHeader,
  OptionField,
  Screen,
  TextField,
} from '@/components';
import { formatMoney } from '@/lib/money';
import { colors, radius, screenPadding, sizes, space } from '@/theme';

import {
  calculateLoan,
  extraLine,
  LOAN_TYPES,
  loanType,
  mathLines,
  readLoanForm,
  type LoanField,
  termLabel,
  type LoanForm,
  type LoanKind,
  type LoanResult,
} from './logic';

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
    months: String(loanType(kind).terms[0]),
    taxCents: null,
    extraCents: null,
  };
}

/**
 * Loan calculator (from Home): the monthly payment for a loan, how it's figured, and what
 * paying extra would save. Nothing is saved, so closing never asks.
 */
export function LoanCalculatorScreen() {
  // Before a type is picked the form shows with general labels (Other) and no length chosen.
  const [form, setForm] = useState<LoanForm>(() => ({ ...startForm('other'), months: '' }));
  const [result, setResult] = useState<LoanResult | null>(null);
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
    setError(null);
    setMissing(null);
  }

  function calculate() {
    if (!typePicked) {
      setError('Pick the type of loan.');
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
    setResult(calculateLoan(read.input));
  }

  return (
    <Screen footer={<Button label="Calculate" onPress={calculate} />}>
      <NavHeader title="Loan calculator" left={{ label: 'Close', onPress: () => router.back() }} />

      <OptionField
        label="Type of loan"
        value={typePicked ? form.kind : null}
        placeholder="Pick the type of loan"
        error={missing === 'type'}
        options={LOAN_TYPES.map((t) => ({
          value: t.kind,
          label: t.label,
          icon: LOAN_ICONS[t.kind],
        }))}
        onChange={(kind) => {
          // A new type starts empty (only the usual length for it is filled in).
          if (!typePicked) {
            // The first pick keeps what they typed and fills in the usual length for the type.
            setTypePicked(true);
            const fresh = startForm(kind);
            setForm({ ...form, kind, months: fresh.months, downCents: null, taxCents: null });
            setError(null);
            setMissing(null);
            return;
          }
          if (kind === form.kind) return;
          setForm(startForm(kind));
          setResult(null);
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
        <Field label="Down payment (optional)">
          <MoneyInput
            size="field"
            cents={form.downCents}
            placeholder={form.kind === 'home' ? '$70,000' : '$5,000'}
            onChange={(downCents) => change({ downCents })}
            error={missing === 'down'}
            accessibilityLabel="Down payment"
          />
        </Field>
      ) : null}

      <TextField
        label="Interest rate (APR %)"
        placeholder={`e.g. ${type.rateExample}`}
        value={form.rate}
        onChangeText={(rate) => change({ rate })}
        error={missing === 'rate'}
        keyboardType="decimal-pad"
        inputMode="decimal"
        maxLength={6}
        hint="The yearly rate from the lender. Use 0 for no interest."
      />

      <View style={styles.section}>
        <TextField
          label="Number of monthly payments"
          value={form.months}
          onChangeText={(months) => change({ months: months.replace(/[^0-9]/g, '') })}
          error={missing === 'months'}
          keyboardType="number-pad"
          inputMode="numeric"
          maxLength={3}
        />
        <View style={styles.chips}>
          {type.terms.map((months) => (
            <Chip
              key={months}
              label={termLabel(months)}
              selected={form.months === String(months)}
              onPress={() => change({ months: String(months) })}
            />
          ))}
        </View>
      </View>

      {type.taxAndInsurance ? (
        <Field label="Property tax and insurance per month (optional)">
          <MoneyInput
            size="field"
            cents={form.taxCents}
            placeholder="$450"
            onChange={(taxCents) => change({ taxCents })}
            accessibilityLabel="Property tax and insurance per month"
          />
        </Field>
      ) : null}

      <Field label="Pay extra each month (optional)">
        <MoneyInput
          size="field"
          cents={form.extraCents}
          placeholder="$100"
          onChange={(extraCents) => change({ extraCents })}
          accessibilityLabel="Extra each month"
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
          Your {loanType(input.kind).label.toLowerCase()} loan
        </AppText>
        <ScrollView contentContainerStyle={styles.section} showsVerticalScrollIndicator={false}>
          <Card tone="green" style={styles.answer}>
            <AppText variant="caption" color="onGreenMuted">
              Monthly payment
            </AppText>
            <Money cents={result.monthlyTotalCents} variant="display" color="white" />
            {input.taxCents > 0 ? (
              <AppText variant="caption" color="onGreenMuted">
                Loan {formatMoney(plan.paymentCents)} + {formatMoney(input.taxCents)} tax and
                insurance
              </AppText>
            ) : null}
            <View style={styles.stats}>
              <Stat label="Borrowed" cents={input.principalCents} />
              <Stat label="Interest" cents={plan.totalInterestCents} />
              <Stat label="Total paid" cents={plan.totalPaidCents} />
            </View>
          </Card>

          {extra ? (
            <Card tone="mint">
              <AppText>{extra}</AppText>
            </Card>
          ) : null}

          <Card style={styles.math}>
            <AppText variant="h2" accessibilityRole="header">
              How it&apos;s figured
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
              Each month, interest is added on what is still owed and the payment comes off. The
              last payment may differ by a few cents. Lenders may add fees, so this is an estimate.
            </AppText>
          </Card>
        </ScrollView>
        <Button label="Done" onPress={onClose} />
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tip: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  flex: { flex: 1 },
  answer: { gap: space.sm },
  stats: { flexDirection: 'row', marginTop: space.xs, gap: space.sm },
  stat: { flex: 1, gap: 2 },
  math: { gap: space.md },
  mathLine: { gap: 2 },
});
