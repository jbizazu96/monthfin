import { router } from 'expo-router';
import { useState } from 'react';
import { Sparkles } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Money, Screen } from '@/components';
import { ProSheet } from '@/features/pro';
import { formatMonth, formatMoney, toDateKey, toMonthKey } from '@/lib/money';
import { useT } from '@/lib/i18n';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import type { Cents } from '@/types';

import { commitOnboarding } from './commit';
import { useOnboarding } from './OnboardingContext';
import { debtFreeEstimate, goalMonthly, monthPlan } from './plan';

function Line({ label, cents }: { label: string; cents: Cents }) {
  return (
    <View style={styles.line}>
      <AppText variant="caption" color="onGreenMuted">
        {label}
      </AppText>
      <Money cents={cents} whole color="white" variant="label" />
    </View>
  );
}

/** Mockup 9: You're all set. "Go to Home" saves everything in one batch. */
export function ReadyScreen() {
  const t = useT();
  const session = useHousehold();
  const { draft } = useOnboarding();
  const currentMonth = toMonthKey(new Date());
  const plan = monthPlan(draft, currentMonth);
  const debtFree = debtFreeEstimate(draft.debts, currentMonth);
  const couple = session?.household.audience === 'couple';
  const [plans, setPlans] = useState(false);

  function finish() {
    if (!session) return;
    commitOnboarding({
      householdId: session.household.id,
      uid: session.user.uid,
      draft,
      today: toDateKey(new Date()),
    });
    // The auth gate sees "onboarded" and switches to the tabs.
  }

  return (
    <Screen footer={<Button label={t('onboarding.ready.goHome')} onPress={finish} />}>
      <Button
        variant="text"
        label={t('common.back')}
        onPress={() => router.back()}
        style={styles.back}
      />
      <View style={styles.intro}>
        <AppText variant="label" color="evergreen">
          {t('onboarding.ready.allSet')}
        </AppText>
        <AppText variant="h1" accessibilityRole="header">
          {t('onboarding.ready.title')}
        </AppText>
      </View>

      <Card tone="green" style={styles.hero}>
        <Line label={t('onboarding.ready.income')} cents={plan.incomeCents} />
        <Line label={t('onboarding.ready.spending')} cents={plan.spendingCents} />
        <Line label={t('onboarding.ready.debts')} cents={plan.debtCents} />
        {draft.goals.map((goal) => {
          const cents = goalMonthly(goal, currentMonth);
          return cents > 0 ? <Line key={goal.key} label={goal.name} cents={cents} /> : null;
        })}
        <View style={styles.divider} />
        <View style={styles.line}>
          <AppText variant="bodyStrong" color="onGreenMuted" style={styles.flex}>
            {t(plan.leftCents >= 0 ? 'onboarding.ready.left' : 'onboarding.ready.over')}
          </AppText>
          {/* Planning more than the income shows as a negative amount in red, e.g. -$350. */}
          <Money
            cents={plan.leftCents}
            whole
            color={plan.leftCents >= 0 ? 'harvest' : 'overRed'}
            style={styles.left}
          />
        </View>
      </Card>

      {debtFree ? (
        <Card>
          <AppText variant="bodyStrong">
            {debtFree.month
              ? t('onboarding.ready.debtFree', { month: formatMonth(debtFree.month, 'MMM yyyy') })
              : t('onboarding.ready.debtFreeNotYet')}
          </AppText>
          <AppText variant="caption" color="inkMuted">
            {debtFree.month
              ? t('onboarding.ready.debtFreeDetail', {
                  amount: formatMoney(debtFree.monthlyCents, { whole: true }),
                  count: debtFree.count,
                })
              : t('onboarding.ready.notCovering')}
          </AppText>
        </Card>
      ) : null}

      <Card>
        <AppText variant="bodyStrong">{t('onboarding.ready.firstExpense')}</AppText>
        <AppText variant="caption" color="inkMuted">
          {t('onboarding.ready.tapPlus')}
        </AppText>
      </Card>

      {/* MonthFin Pro (Josue's choice): a card with a button, never a page in the way. */}
      <Card tone="mint" style={styles.pro}>
        <View style={styles.proHeader}>
          <View style={styles.proIcon}>
            <Sparkles size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
          </View>
          <AppText variant="h2" style={styles.flex}>
            {t(couple ? 'onboarding.ready.proCoupleTitle' : 'onboarding.ready.proTitle')}
          </AppText>
        </View>
        <AppText color="inkMuted">
          {t(couple ? 'onboarding.ready.proCouple' : 'onboarding.ready.proFree')}
        </AppText>
        <Button
          variant="secondary"
          label={t('onboarding.ready.seePlans')}
          onPress={() => setPlans(true)}
        />
      </Card>
      <ProSheet
        visible={plans}
        reason={couple ? { kind: 'couple' } : { kind: 'upgrade' }}
        onClose={() => setPlans(false)}
        onBought={() => setPlans(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', paddingHorizontal: 0 },
  intro: { gap: space.sm },
  hero: { gap: space.md },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space.md,
  },
  divider: { height: 1, backgroundColor: colors.evergreen700, marginVertical: space.xs },
  flex: { flex: 1 },
  left: { fontSize: 32 },
  pro: { gap: space.md },
  proHeader: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  proIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
