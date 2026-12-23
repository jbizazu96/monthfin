import { CircleCheck } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText, Card } from '@/components';
import { formatMoney, formatMonth, monthInText } from '@/lib/money';
import { colors, radius, sizes, space } from '@/theme';
import type { Cents, MonthKey } from '@/types';

import type { PlanStep } from './logic';
import { t, useT } from '@/lib/i18n';

const whole = (cents: Cents) => formatMoney(cents, { whole: true });

/**
 * "Your plan, step by step" on the payoff plan page (Josue's request): what to pay on each debt,
 * from now until the debt it focuses on is paid off, then the next step, down to debt-free.
 * The first step (now) is highlighted. Steps come from `planSteps`.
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
      <Card flush>
        {steps.map((step, i) => (
          <View
            key={step.to}
            accessible
            style={[styles.row, i > 0 && styles.divider]}
            accessibilityLabel={stepLabel(step, i + 1)}
          >
            <View style={[styles.place, i === 0 && styles.placeNow]}>
              <AppText variant="bodyStrong" color={i === 0 ? 'amberInk' : 'inkMuted'}>
                {i + 1}
              </AppText>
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
        <View style={[styles.row, styles.divider]} accessible>
          <View style={[styles.place, styles.placeDone]}>
            <CircleCheck size={18} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
          </View>
          <AppText variant="bodyStrong" color="evergreen" style={styles.flex}>
            {t('debtPlan.debtFreeIn', { month: monthInText(debtFreeMonth, 'MMM yyyy') })}
          </AppText>
        </View>
      </Card>
    </View>
  );
}

/** "Now to Aug 2027 · 9 months", "Sep 2027 to Oct 2028 · 14 months", "Sep 2027 · 1 month". */
function when(step: PlanStep): string {
  const to = formatMonth(step.to, 'MMM yyyy');
  const range =
    step.from === null
      ? t('debtPlan.stepNow', { to })
      : step.from === step.to
        ? to
        : t('debtPlan.stepRange', { from: formatMonth(step.from, 'MMM yyyy'), to });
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
  flex: { flex: 1, gap: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
  place: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    backgroundColor: colors.track,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeNow: { backgroundColor: colors.amberWash },
  placeDone: { backgroundColor: colors.mintWash },
});
