import { CircleCheck } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText, Card } from '@/components';
import { formatMoney, formatMonth, monthInText } from '@/lib/money';
import { colors, sizes, space } from '@/theme';
import type { Cents, MonthKey } from '@/types';

import type { PlanStep } from './logic';
import { t, useT } from '@/lib/i18n';

const DOT = 28;

const whole = (cents: Cents) => formatMoney(cents, { whole: true });

/**
 * "Your plan, step by step" on the payoff plan page (Josue's request): what to pay on each debt,
 * from now until the debt it focuses on is paid off, then the next step, down to debt-free.
 * Drawn as a timeline: round numbered dots joined by a line, the first step (now) in harvest,
 * debt-free at the end with a check. Steps come from `planSteps`.
 */
export function PlanStepsCard({
  steps,
  totalCents,
  debtFreeMonth,
}: {
  steps: PlanStep[];
  totalCents: Cents;
  debtFreeMonth: MonthKey;
}) {
  useT();
  return (
    <View style={styles.wrap}>
      <AppText variant="h2" accessibilityRole="header">
        {t('debtPlan.stepsTitle')}
      </AppText>
      <AppText variant="caption" color="inkMuted">
        {t('debtPlan.stepsTotal', { amount: whole(totalCents) })}
      </AppText>
      <Card style={styles.card}>
        {steps.map((step, i) => (
          <View
            key={step.to}
            accessible
            style={styles.row}
            accessibilityLabel={stepLabel(step, i + 1)}
          >
            <View style={styles.rail}>
              <View style={[styles.place, i === 0 && styles.placeNow]}>
                <AppText variant="label" color={i === 0 ? 'ink' : 'inkMuted'}>
                  {i + 1}
                </AppText>
              </View>
              <View style={[styles.line, i === 0 && styles.lineNow]} />
            </View>
            <View style={styles.flex}>
              <AppText variant="caption" color={i === 0 ? 'amberInk' : 'inkMuted'}>
                {when(step)}
              </AppText>
              <AppText variant="bodyStrong">{payLine(step)}</AppText>
              {step.others.map((other) => (
                <AppText key={other.name} color="inkMuted">
                  {t('debtPlan.keepPaying', { amount: whole(other.cents), name: other.name })}
                </AppText>
              ))}
              {step.paidOff.map((name) => (
                <AppText key={name} variant="label" color="evergreen">
                  {t('debtPlan.paidOffIn', { name, month: monthInText(step.to, 'MMM yyyy') })}
                </AppText>
              ))}
            </View>
          </View>
        ))}
        <View style={styles.row} accessible>
          <View style={styles.rail}>
            <View style={[styles.place, styles.placeDone]}>
              <CircleCheck size={18} color={colors.white} strokeWidth={sizes.iconStroke} />
            </View>
          </View>
          <AppText variant="bodyStrong" color="evergreen" style={styles.last}>
            {t('debtPlan.debtFreeIn', { month: monthInText(debtFreeMonth, 'MMM yyyy') })}
          </AppText>
        </View>
      </Card>
    </View>
  );
}

/** "Now to Aug 2027 · 9 months", "Sep 2027 to Oct 2028 · 14 months", "Sep 2027 · 1 month". */
function when(step: PlanStep): string {
  // Inside a sentence French months are lowercase; alone, the month starts the line.
  const to = monthInText(step.to, 'MMM yyyy');
  const range =
    step.from === null
      ? t('debtPlan.stepNow', { to })
      : step.from === step.to
        ? formatMonth(step.to, 'MMM yyyy')
        : t('debtPlan.stepRange', { from: monthInText(step.from, 'MMM yyyy'), to });
  return `${range} · ${t('debtPlan.months', { count: step.months })}`;
}

function payLine(step: PlanStep): string {
  const values = { amount: whole(step.focus.cents), name: step.focus.name };
  return step.others.length === 0 ? t('debtPlan.payAll', values) : t('debtPlan.payOn', values);
}

function stepLabel(step: PlanStep, n: number): string {
  return [
    t('debtPlan.stepLabel', { n }),
    when(step),
    payLine(step),
    ...step.others.map((o) => t('debtPlan.keepPaying', { amount: whole(o.cents), name: o.name })),
    ...step.paidOff.map((name) =>
      t('debtPlan.paidOffIn', { name, month: monthInText(step.to, 'MMM yyyy') }),
    ),
  ].join('. ');
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  card: {},
  last: { flex: 1, paddingTop: 4 },
  flex: { flex: 1, gap: 2, paddingBottom: space.lg, paddingTop: 4 },
  row: { flexDirection: 'row', alignItems: 'stretch', gap: space.md },
  // The dot and, under it, the line down to the next step.
  rail: { width: DOT, alignItems: 'center' },
  line: { flex: 1, width: 2, marginVertical: 2, backgroundColor: colors.border },
  lineNow: { backgroundColor: colors.harvest },
  place: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    backgroundColor: colors.track,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeNow: { backgroundColor: colors.harvest },
  placeDone: { backgroundColor: colors.evergreen },
});
