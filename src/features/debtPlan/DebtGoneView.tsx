import { router } from 'expo-router';
import { RefreshCw } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, LoadingScreen, Money, Screen } from '@/components';
import { formatMoney, monthInText } from '@/lib/money';
import { AskCoachButton } from '@/features/coach/AskCoachButton';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import type { Account, Cents } from '@/types';

import { DebtSegments } from './DebtSegments';
import { GoneMark } from './GoneMark';
import { debtGone, downToGo, payoffQuestions } from './logic';
import { useDebtPlanData } from './useDebtPlanData';
import { t, useT } from '@/lib/i18n';

/**
 * Debt payoff plan, "A debt is gone" (B3): shown instead of "Payment saved" when a payment
 * brings a debt to $0. Debts left, the debt-free date, and where its monthly payment goes now.
 */
export function DebtGoneView({ account, beforeCents }: { account: Account; beforeCents: Cents }) {
  useT();
  const session = useHousehold();
  const data = useDebtPlanData(session?.household.id ?? '');
  if (!session) return null;
  if (!data) return <LoadingScreen tone="linen" />;

  const gone = debtGone({
    account,
    accounts: data.accounts,
    entries: data.entries,
    recurring: data.recurring,
    plan: data.plan,
    currentMonth: data.currentMonth,
  });
  const paid = gone.total - gone.left;
  const badge =
    gone.left === 0 ? t('debtPlan.debtFree') : paid === 1 ? t('debtPlan.firstPaidOff') : null;
  const whole = (c: Cents) => formatMoney(c, { whole: true });
  const freed = gone.freedCents;

  function seeNext() {
    router.replace(data?.plan ? '/debt-plan' : '/debt-plan/compare');
  }

  return (
    <Screen
      floatFooter
      backdrop={<WashBackdrop color={colors.amberWash} />}
      floating={
        <AskCoachButton
          title={t('debtPlan.askCoach')}
          questions={payoffQuestions({
            kind: 'gone',
            name: account.name,
            freedCents: freed,
            debtsLeft: gone.left,
          })}
        />
      }
      footer={
        <>
          {gone.left > 0 ? (
            <Button
              variant="celebration"
              label={data.plan ? t('debtPlan.seeNext') : t('debtPlan.makePlan')}
              onPress={seeNext}
            />
          ) : null}
          <Button
            label={t('debtPlan.done')}
            variant={gone.left > 0 ? 'text' : 'celebration'}
            onPress={() => router.back()}
          />
        </>
      }
    >
      <View style={styles.top}>
        <GoneMark />
        {badge ? (
          <View style={styles.badge}>
            <AppText variant="label" color="amberInk">
              {t('debtPlan.newBadge', { badge })}
            </AppText>
          </View>
        ) : null}
        <AppText variant="h1" accessibilityRole="header">
          {t('debtPlan.isPaidOff', { name: account.name, line: downToGo(paid, gone.left) })}
        </AppText>
      </View>

      <Rise order={1}>
        <Card tone="green" style={styles.card}>
          <HeroGradient />
          <View
            style={styles.row}
            accessible
            accessibilityLabel={t('debtPlan.wasNow', {
              name: account.name,
              amount: whole(beforeCents),
              zero: whole(0),
            })}
          >
            <AppText color="onGreenMuted" style={styles.flex}>
              {account.name}
            </AppText>
            <Money cents={beforeCents} whole color="onGreenMuted" style={styles.struck} />
            <Money cents={0} whole color="harvest" variant="h2" />
          </View>
          <View style={styles.row}>
            <AppText color="onGreenMuted" style={styles.flex}>
              {t('debtPlan.debtsLeftTitle')}
            </AppText>
            <AppText variant="bodyStrong" color="white">
              {t('debtPlan.leftOf', { left: gone.left, total: gone.total })}
            </AppText>
          </View>
          <DebtSegments
            onGreen
            segments={gone.segments}
            label={t('debtPlan.paidOfTotal', { paid, total: gone.total })}
          />
          {gone.debtFreeMonth ? (
            <AppText variant="caption" color="onGreenMuted">
              {t(data.plan ? 'debtPlan.withPlan' : 'debtPlan.atPace', {
                month: monthInText(gone.debtFreeMonth, 'MMMM yyyy'),
              })}
            </AppText>
          ) : null}
        </Card>
      </Rise>

      {gone.left > 0 && freed > 0 ? (
        <Rise order={2}>
          <Card tone="mint" style={styles.note}>
            <View style={styles.noteIcon}>
              <RefreshCw size={18} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
            </View>
            {gone.next ? (
              <AppText style={styles.flex}>
                {t('debtPlan.rollsNext', {
                  freed: whole(freed),
                  name: account.name,
                  next: gone.next.name,
                  amount: whole(gone.next.monthlyCents),
                  month: monthInText(gone.next.winMonth, 'MMM yyyy'),
                })}
              </AppText>
            ) : (
              <AppText style={styles.flex}>
                {t('debtPlan.isFree', { freed: whole(freed), name: account.name })}
              </AppText>
            )}
          </Card>
        </Rise>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { gap: space.lg, marginTop: space.xl, alignItems: 'flex-start' },
  noteIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    backgroundColor: colors.amberWash,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  card: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  struck: { textDecorationLine: 'line-through' },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.lg },
});
