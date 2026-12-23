import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  LoadingScreen,
  Money,
  NavHeader,
  ProgressBar,
  Screen,
  ViewMore,
} from '@/components';
import { confirmDeleteGoal } from '@/features/goals/confirmDeleteGoal';
import { useAccounts, useBalanceEntries, useGoals, useRecurring } from '@/lib/firebase';
import { pageOf } from '@/lib/hooks/usePaged';
import {
  debtBalanceHistory,
  decimalMark,
  formatMoney,
  formatMonth,
  monthInText,
  nextMilestone,
  originalDebt,
  paidOffShare,
  paidSince,
  projectBalances,
  parseDateKey,
  toMonthKey,
} from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { colors, radius, space } from '@/theme';

import { BalanceChart } from './BalanceChart';
import {
  balanceMonths,
  monthlyPayment,
  paidSinceDate,
  paymentsFor,
  shortDate,
  whatIfs,
} from './logic';
import { t, useT } from '@/lib/i18n';

/**
 * Mockup 18: Debt detail, opened from Activity. What's left, how it went down this year, when
 * it will be paid off (and how much sooner paying a bit more would make it), recent payments,
 * and "Log a payment", which opens Quick add on Debt with this debt picked.
 */
export function DebtScreen() {
  useT();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const accounts = useAccounts(hid);
  const entries = useBalanceEntries(hid);
  const recurring = useRecurring(hid);
  const goals = useGoals(hid);
  const [extra, setExtra] = useState(0);
  // Payments, newest first: 10 at a time.
  const [pages, setPages] = useState(1);

  if (!session) return null;
  if (!accounts || !entries) return <LoadingScreen />;
  const account = accounts.find((a) => a.id === id);
  if (!account) {
    return (
      <Screen>
        <NavHeader left={{ label: t('common.back'), onPress: () => router.back() }} />
        <AppText color="inkMuted">{t('debt.gone')}</AppText>
      </Screen>
    );
  }

  const currentMonth = toMonthKey(new Date());
  const months = balanceMonths(account.openedOn, currentMonth);
  const history = debtBalanceHistory(account, entries, months);
  const balance = Math.max(0, history[history.length - 1] ?? 0);
  const since = paidSinceDate(account.openedOn, currentMonth);
  const paid = paidSince(account.id, entries, since);
  const monthly = monthlyPayment(account, recurring ?? []);
  const options = whatIfs(balance, account.interestRate, monthly, currentMonth);
  const chosen = options.find((o) => o.extraCents === extra) ?? options[0];
  // What's ahead at the payment picked in the green card: a dotted line down to $0.
  const ahead = chosen.month
    ? projectBalances(balance, account.interestRate, chosen.monthlyCents)
    : [];
  const original = originalDebt(account, entries);
  const share = paidOffShare(account, entries);
  const percent = Math.floor(share * 100);
  const milestone = nextMilestone(share, original);
  const allPayments = paymentsFor(entries, account.id);
  const payments = pageOf(allPayments, pages);
  // Its pay-off goal, if there is one (Home opens this page from that goal).
  const goal = (goals ?? []).find((g) => g.type === 'pay_off' && g.accountId === account.id);
  const sinceLabel = since.endsWith('-01-01')
    ? t('debt.sinceJanuary')
    : monthInText(toMonthKey(parseDateKey(since)), 'MMMM');

  return (
    <Screen
      footer={
        <Button
          label={t('debt.logPayment')}
          onPress={() =>
            router.push({ pathname: '/add', params: { kind: 'debt', account: account.id } })
          }
        />
      }
    >
      <NavHeader
        left={{ label: t('common.back'), onPress: () => router.back() }}
        right={{
          label: t('debt.edit'),
          onPress: () => router.push({ pathname: '/debts/[id]/edit', params: { id: account.id } }),
        }}
      />

      <View style={styles.header}>
        <AppText color="inkMuted">
          {account.name}
          {account.interestRate
            ? t('debt.interest', { rate: String(account.interestRate).replace('.', decimalMark()) })
            : ''}
        </AppText>
        <Money
          cents={balance}
          variant="display"
          accessibilityLabel={t('debt.left', { amount: formatMoney(balance) })}
        />
        {paid > 0 ? (
          <AppText variant="label" color="evergreen">
            {t('debt.paidSince', { amount: formatMoney(paid, { whole: true }), month: sinceLabel })}
          </AppText>
        ) : null}
      </View>

      {original > 0 ? (
        <Card style={styles.progressCard}>
          <View style={styles.row}>
            <AppText variant="h2" style={styles.flex}>
              {t('debt.progress')}
            </AppText>
            <AppText variant="h2" color="evergreen">
              {percent}%
            </AppText>
          </View>
          <ProgressBar value={share} accessibilityLabel={t('debt.percentPaidOff', { percent })} />
          <AppText variant="caption" color="inkMuted">
            {t('debt.paidOfTotal', {
              paid: formatMoney(Math.max(0, original - balance), { whole: true }),
              total: formatMoney(original, { whole: true }),
            })}
            {' · '}
            {milestone
              ? t('debt.nextMilestone', {
                  percent: milestone.percent,
                  amount: formatMoney(milestone.awayCents, { whole: true }),
                })
              : t('debt.allPaidOff')}
          </AppText>
        </Card>
      ) : null}

      <Card style={styles.chartCard}>
        <View style={styles.row}>
          <AppText variant="h2" style={styles.flex}>
            {ahead.length > 0 ? t('debt.balanceAhead') : t('debt.balanceYear')}
          </AppText>
          <AppText variant="caption" color="inkMuted">
            {t('debt.fromTo', {
              from: formatMonth(months[0], ahead.length > 0 ? 'MMM yyyy' : 'MMM'),
              to:
                ahead.length > 0 && chosen.month
                  ? monthInText(chosen.month, 'MMM yyyy')
                  : monthInText(currentMonth, 'MMM'),
            })}
          </AppText>
        </View>
        {ahead.length > 0 && chosen.month ? (
          <>
            <BalanceChart
              balances={history}
              ahead={ahead}
              label={t('debt.chartLabel', { name: account.name })}
              endText={t('debt.zeroBy', {
                amount: formatMoney(0, { whole: true }),
                month: formatMonth(chosen.month, 'MMM yyyy'),
              })}
              accessibilityText={t('debt.aheadChartLabel', {
                name: account.name,
                first: formatMoney(history[0] ?? 0, { whole: true }),
                from: monthInText(months[0], 'MMMM yyyy'),
                now: formatMoney(balance, { whole: true }),
                amount: formatMoney(chosen.monthlyCents, { whole: true }),
                month: monthInText(chosen.month, 'MMMM yyyy'),
              })}
            />
            <View style={styles.legend} importantForAccessibility="no-hide-descendants">
              {history.length >= 2 ? (
                <View style={styles.legendItem}>
                  <View style={styles.solid} />
                  <AppText variant="caption" color="inkMuted">
                    {t('debt.soFar')}
                  </AppText>
                </View>
              ) : null}
              <View style={styles.legendItem}>
                <View style={styles.dashes}>
                  <View style={styles.dash} />
                  <View style={styles.dash} />
                  <View style={styles.dash} />
                </View>
                <AppText variant="caption" color="inkMuted">
                  {t('debt.atAMonth', {
                    amount: formatMoney(chosen.monthlyCents, { whole: true }),
                  })}
                </AppText>
              </View>
            </View>
          </>
        ) : history.length >= 2 ? (
          <BalanceChart balances={history} label={t('debt.chartLabel', { name: account.name })} />
        ) : (
          <AppText variant="caption" color="inkMuted">
            {t('debt.lineStartsNext')}
          </AppText>
        )}
      </Card>

      <Card tone="green" style={styles.freeCard}>
        {balance <= 0 ? (
          <AppText variant="h2" color="white">
            {t('debt.paidOffWell')}
          </AppText>
        ) : (
          <>
            <View style={styles.row}>
              <AppText color="onGreenMuted" style={styles.flex}>
                {t('debt.freeDate')}
              </AppText>
              <AppText variant="h1" color="white">
                {chosen.month ? formatMonth(chosen.month, 'MMM yyyy') : t('debt.notYet')}
              </AppText>
            </View>
            <AppText color="white">{freeText(chosen, options[0].monthlyCents)}</AppText>
            {options[0].monthlyCents > 0 ? (
              <View style={styles.chips} accessibilityRole="radiogroup">
                {options.map((option) => {
                  const selected = option.extraCents === chosen.extraCents;
                  return (
                    <Pressable
                      key={option.extraCents}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                      accessibilityLabel={t('debt.aMonth', {
                        amount: formatMoney(option.monthlyCents, { whole: true }),
                      })}
                      onPress={() => setExtra(option.extraCents)}
                      style={({ pressed }) => [
                        styles.chip,
                        selected && styles.chipSelected,
                        pressed && styles.pressed,
                      ]}
                    >
                      <AppText variant="label" color="white">
                        {t('debt.perMonth', {
                          amount: formatMoney(option.monthlyCents, { whole: true }),
                        })}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </>
        )}
      </Card>

      {payments.length > 0 ? (
        <Card flush>
          {payments.map((entry, index) => (
            <Pressable
              key={entry.id}
              accessibilityRole="button"
              accessibilityLabel={t('debt.paymentLabel', {
                date: shortDate(entry.date),
                amount: formatMoney(entry.amountCents),
              })}
              accessibilityHint={t('debt.paymentHint')}
              onPress={() => router.push({ pathname: '/entry/[id]', params: { id: entry.id } })}
              style={({ pressed }) => [
                styles.payment,
                index > 0 && styles.divider,
                pressed && styles.rowPressed,
              ]}
            >
              <AppText style={styles.flex}>
                {t('debt.payment', { date: shortDate(entry.date) })}
              </AppText>
              <Money cents={-entry.amountCents} signed />
            </Pressable>
          ))}
          <ViewMore
            hidden={allPayments.length - payments.length}
            onPress={() => setPages(pages + 1)}
          />
        </Card>
      ) : (
        <AppText variant="caption" color="inkMuted" align="center">
          {t('debt.noPayments')}
        </AppText>
      )}

      {goal ? (
        <Card style={styles.goal}>
          <View style={styles.flex}>
            <AppText variant="bodyStrong">{t('debt.payOffGoal')}</AppText>
            <AppText variant="caption" color="inkMuted">
              {t('debt.goalBy', {
                name: goal.name,
                month: monthInText(goal.targetDate, 'MMM yyyy'),
              })}
            </AppText>
          </View>
          <Button
            variant="text"
            label={t('debt.deleteGoal')}
            accessibilityHint={t('debt.deleteGoalHint')}
            onPress={() =>
              confirmDeleteGoal(hid, goal, {
                goals: goals ?? [],
                accounts,
                entries,
                recurring: recurring ?? [],
              })
            }
          />
        </Card>
      ) : null}
    </Screen>
  );
}

/** The sentence under the debt-free date, for the option picked. */
function freeText(
  chosen: { extraCents: number; month: string | null; monthsSooner: number },
  monthlyCents: number,
): string {
  if (monthlyCents <= 0) return t('debt.addPayment');
  const amount = formatMoney(monthlyCents, { whole: true });
  if (!chosen.month) return t('debt.noInterestCover', { amount });
  if (chosen.extraCents === 0) return t('debt.tapAmount', { amount });
  return t('debt.payMore', {
    amount,
    more: formatMoney(chosen.extraCents, { whole: true }),
    month: monthInText(chosen.month, 'MMM yyyy'),
    count: chosen.monthsSooner,
  });
}

const styles = StyleSheet.create({
  goal: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  header: { gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  chartCard: { gap: space.md },
  progressCard: { gap: space.sm },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  solid: { width: 18, height: 3, borderRadius: 2, backgroundColor: colors.evergreen },
  dashes: { flexDirection: 'row', gap: 3 },
  dash: { width: 4, height: 2, backgroundColor: colors.evergreen },
  freeCard: { gap: space.md },
  chips: { flexDirection: 'row', gap: space.sm },
  chip: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.md,
    backgroundColor: colors.evergreen700,
    borderWidth: 1.5,
    borderColor: colors.evergreen700,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipSelected: { borderColor: colors.harvest },
  pressed: { opacity: 0.8 },
  payment: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 48,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
  rowPressed: { backgroundColor: colors.mintWash },
});
