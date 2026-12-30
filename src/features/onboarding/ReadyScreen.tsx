import { router } from 'expo-router';
import { CalendarCheck, PartyPopper, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Money, RowIcon, Screen } from '@/components';
import { ProPlans } from '@/features/pro/ProSheet';
import { hidePartnerInvite, markHomeAsked, signOutUser } from '@/lib/firebase';
import { justBought } from '@/lib/paywall';
import { showToast } from '@/lib/toast';
import { AFTER_SEND_DAYS, hideUntil } from '@/features/settings/partnerInvite';
import { storeReady } from '@/lib/purchases';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { formatMonth, formatMoney, toDateKey, toMonthKey } from '@/lib/money';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { useT } from '@/lib/i18n';
import { useHousehold } from '@/lib/session';
import { colors, space } from '@/theme';
import type { Cents } from '@/types';

import { InvitePartnerStep } from './InvitePartnerStep';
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

/**
 * Mockup 9: You're all set, then the plans with the free trial. Starting the trial (or a plan)
 * saves everything in one batch and opens Home; there's no way past it without one.
 */
export function ReadyScreen() {
  const t = useT();
  const session = useHousehold();
  const { draft } = useOnboarding();
  const currentMonth = toMonthKey(new Date());
  const plan = monthPlan(draft, currentMonth);
  const debtFree = debtFreeEstimate(draft.debts, currentMonth);
  const couple = session?.household.audience === 'couple';
  const large = useLargeText();
  const store = storeReady();
  // After starting Pro Couple here, a Couple household is offered to invite the partner first.
  const [inviting, setInviting] = useState(false);

  function bought() {
    if (couple && justBought() === 'couple') setInviting(true);
    else finish();
  }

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

  if (inviting && session) {
    const partnerName = session.household.partnerName;
    return (
      <InvitePartnerStep
        fromName={session.profile.name}
        partnerName={partnerName}
        onDone={(sent) => {
          const today = toDateKey(new Date());
          // Asked here already, so no popup on Home: "Not now" leaves the card there, and after
          // sending it waits while the code works (48 hours).
          void markHomeAsked(session.user.uid, 'invite', today);
          if (sent) void hidePartnerInvite(session.user.uid, hideUntil(today, AFTER_SEND_DAYS));
          finish();
          if (sent) showToast(t('invite.sentTitle'), t('invite.sentBody'));
        }}
      />
    );
  }

  return (
    <Screen
      backdrop={<WashBackdrop color={colors.mintWash} />}
      floatFooter={!store}
      footer={store ? undefined : <Button label={t('onboarding.ready.goHome')} onPress={finish} />}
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

      {/* The last page is the plans, with the free trial (Josue's rule, Dec 26, 2026): the
          budget is saved once a plan or the trial starts. */}
      {/* A phone whose store isn't set up yet (Android until Google Play) can't buy anything:
          it goes straight to Home, everything open. */}
      {store ? (
        <>
          <Rise order={3}>
            <ProPlans reason={{ kind: 'start', couple }} onBought={bought} onRestored={finish} />
          </Rise>
          <Button
            variant="dangerText"
            label={t('onboarding.ready.logOut')}
            onPress={() => void signOutUser()}
            style={styles.logOut}
          />
        </>
      ) : null}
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
  logOut: { alignSelf: 'center', paddingHorizontal: space.lg },
});
