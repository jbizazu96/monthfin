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
  Screen,
  ViewMore,
} from '@/components';
import { confirmDeleteGoal } from '@/features/goals/confirmDeleteGoal';
import { useAccounts, useBalanceEntries, useGoals, useRecurring } from '@/lib/firebase';
import { pageOf } from '@/lib/hooks/usePaged';
import {
  debtBalanceHistory,
  formatMoney,
  formatMonth,
  paidSince,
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

/**
 * Mockup 18: Debt detail, opened from Activity. What's left, how it went down this year, when
 * it will be paid off (and how much sooner paying a bit more would make it), recent payments,
 * and "Log a payment", which opens Quick add on Debt with this debt picked.
 */
export function DebtScreen() {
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
        <NavHeader left={{ label: 'Back', onPress: () => router.back() }} />
        <AppText color="inkMuted">This debt isn’t here anymore.</AppText>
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
  const allPayments = paymentsFor(entries, account.id);
  const payments = pageOf(allPayments, pages);
  // Its pay-off goal, if there is one (Home opens this page from that goal).
  const goal = (goals ?? []).find((g) => g.type === 'pay_off' && g.accountId === account.id);
  const sinceLabel = since.endsWith('-01-01')
    ? 'January'
    : formatMonth(toMonthKey(parseDateKey(since)), 'MMMM');

  return (
    <Screen
      footer={
        <Button
          label="Log a payment"
          onPress={() =>
            router.push({ pathname: '/add', params: { kind: 'debt', account: account.id } })
          }
        />
      }
    >
      <NavHeader
        left={{ label: 'Back', onPress: () => router.back() }}
        right={{
          label: 'Edit',
          onPress: () => router.push({ pathname: '/debts/[id]/edit', params: { id: account.id } }),
        }}
      />

      <View style={styles.header}>
        <AppText color="inkMuted">
          {account.name}
          {account.interestRate ? ` · ${account.interestRate}% interest` : ''}
        </AppText>
        <Money
          cents={balance}
          variant="display"
          accessibilityLabel={`${formatMoney(balance)} left`}
        />
        {paid > 0 ? (
          <AppText variant="label" color="evergreen">
            {formatMoney(paid, { whole: true })} paid off since {sinceLabel}
          </AppText>
        ) : null}
      </View>

      <Card style={styles.chartCard}>
        <View style={styles.row}>
          <AppText variant="h2" style={styles.flex}>
            Balance this year
          </AppText>
          <AppText variant="caption" color="inkMuted">
            {formatMonth(months[0], 'MMM')} to {formatMonth(currentMonth, 'MMM')}
          </AppText>
        </View>
        {history.length >= 2 ? (
          <BalanceChart balances={history} label={`${account.name} balance this year`} />
        ) : (
          <AppText variant="caption" color="inkMuted">
            Your balance line starts next month, once there are two months to compare.
          </AppText>
        )}
      </Card>

      <Card tone="green" style={styles.freeCard}>
        {balance <= 0 ? (
          <AppText variant="h2" color="white">
            Paid off. Well done!
          </AppText>
        ) : (
          <>
            <View style={styles.row}>
              <AppText color="onGreenMuted" style={styles.flex}>
                Debt-free date
              </AppText>
              <AppText variant="h1" color="white">
                {chosen.month ? formatMonth(chosen.month, 'MMM yyyy') : 'Not yet'}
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
                      accessibilityLabel={`${formatMoney(option.monthlyCents, { whole: true })} a month`}
                      onPress={() => setExtra(option.extraCents)}
                      style={({ pressed }) => [
                        styles.chip,
                        selected && styles.chipSelected,
                        pressed && styles.pressed,
                      ]}
                    >
                      <AppText variant="label" color="white">
                        {formatMoney(option.monthlyCents, { whole: true })} / mo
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
              accessibilityLabel={`${shortDate(entry.date)} payment, ${formatMoney(entry.amountCents)}`}
              accessibilityHint="Change or delete this payment"
              onPress={() => router.push({ pathname: '/entry/[id]', params: { id: entry.id } })}
              style={({ pressed }) => [
                styles.payment,
                index > 0 && styles.divider,
                pressed && styles.rowPressed,
              ]}
            >
              <AppText style={styles.flex}>{shortDate(entry.date)} · Payment</AppText>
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
          No payments logged yet.
        </AppText>
      )}

      {goal ? (
        <Card style={styles.goal}>
          <View style={styles.flex}>
            <AppText variant="bodyStrong">Pay-off goal</AppText>
            <AppText variant="caption" color="inkMuted">
              {goal.name} · by {formatMonth(goal.targetDate, 'MMM yyyy')}
            </AppText>
          </View>
          <Button
            variant="text"
            label="Delete goal"
            accessibilityHint="Asks first. Only the goal goes; the debt and its payments stay."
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
  if (monthlyCents <= 0) return 'Add a monthly payment to see when this will be paid off.';
  const paying = `Paying ${formatMoney(monthlyCents, { whole: true })} a month.`;
  if (!chosen.month)
    return `${paying} That doesn’t cover the interest yet, so the balance won’t go down.`;
  if (chosen.extraCents === 0) return `${paying} Tap an amount to see what paying more would do.`;
  const more = formatMoney(chosen.extraCents, { whole: true });
  const sooner =
    chosen.monthsSooner === 1 ? '1 month sooner' : `${chosen.monthsSooner} months sooner`;
  return `${paying} Add ${more} more each month and you’d finish in ${formatMonth(chosen.month, 'MMM yyyy')}, ${sooner}.`;
}

const styles = StyleSheet.create({
  goal: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  header: { gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  chartCard: { gap: space.md },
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
