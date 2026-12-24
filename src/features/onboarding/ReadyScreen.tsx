import { router } from 'expo-router';
import { useState } from 'react';
import { CalendarCheck, PartyPopper, Plus, Sparkles } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Money, RowIcon, Screen } from '@/components';
import { ProSheet } from '@/features/pro';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { formatMonth, formatMoney, toDateKey, toMonthKey } from '@/lib/money';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { useT } from '@/lib/i18n';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import type { Cents } from '@/types';

import { OnboardingHero } from './OnboardingHero';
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
  const large = useLargeText();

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
    <Screen
      backdrop={<WashBackdrop color={colors.mintWash} />}
      floatFooter
      footer={<Button label={t('onboarding.ready.goHome')} onPress={finish} />}
    >
      <Button
        variant="text"
        label={t('common.back')}
        onPress={() => router.back()}
        style={styles.back}
      />
      <Rise order={0}>
        <OnboardingHero
          icon={PartyPopper}
          label={t('onboarding.ready.allSet')}
          title={t('onboarding.ready.title')}
        >
          <View style={styles.divider} />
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
        </OnboardingHero>
      </Rise>

      {debtFree ? (
        <Rise order={1}>
          <Card style={styles.row}>
            {large ? null : <RowIcon icon={CalendarCheck} tint="blue" />}
            <View style={styles.flex}>
              <AppText variant="bodyStrong">
                {debtFree.month
                  ? t('onboarding.ready.debtFree', {
                      month: formatMonth(debtFree.month, 'MMM yyyy'),
                    })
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
            </View>
          </Card>
        </Rise>
      ) : null}

      <Rise order={2}>
        <Card style={styles.row}>
          {large ? null : <RowIcon icon={Plus} tint="green" />}
          <View style={styles.flex}>
            <AppText variant="bodyStrong">{t('onboarding.ready.firstExpense')}</AppText>
            <AppText variant="caption" color="inkMuted">
              {t('onboarding.ready.tapPlus')}
            </AppText>
          </View>
        </Card>
      </Rise>

      {/* MonthFin Pro (Josue's choice): a card with a button, never a page in the way. */}
      <Rise order={3}>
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
      </Rise>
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
  back: { alignSelf: 'flex-start', paddingHorizontal: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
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
