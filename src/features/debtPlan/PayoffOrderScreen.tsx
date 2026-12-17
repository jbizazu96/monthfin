import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, LoadingScreen, Money, NavHeader, Screen } from '@/components';
import { deleteDebtPlan, reportWriteError, saveDebtPlan } from '@/lib/firebase';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { formatMoney, formatMonth } from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { showToast } from '@/lib/toast';
import { colors, radius, space } from '@/theme';
import type { DebtStrategy } from '@/types';

import { DebtSegments } from './DebtSegments';
import {
  debtSegments,
  focusPayment,
  nextWinText,
  runStrategy,
  strategyInfo,
  type OrderedDebt,
} from './logic';
import { useDebtPlanData } from './useDebtPlanData';

/**
 * Debt payoff plan, "Your payoff order" (B2). Two ways in:
 * - From "Use …" on the compare page, with `strategy` and `extra` params: a preview. Nothing is
 *   saved until "Save this plan" (Josue's rule: the family creates the plan on purpose).
 *   Back returns to the compare page.
 * - Without params (the saved plan's card, Home's "Next win"): the saved plan, with "Change".
 * The debt to focus on now is highlighted; the hero names the next win and where its money goes.
 */
export function PayoffOrderScreen() {
  const params = useLocalSearchParams<{ strategy?: string; extra?: string }>();
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const data = useDebtPlanData(hid);
  const large = useLargeText();

  if (!session) return null;
  if (!data) return <LoadingScreen tone="linen" />;
  const { plan } = data;
  const previewing = params.strategy === 'snowball' || params.strategy === 'avalanche';
  const shown = previewing
    ? {
        strategy: params.strategy as DebtStrategy,
        extraCents: Math.max(0, Math.round(Number(params.extra) || 0)),
      }
    : plan;
  if (!shown || data.debts.length === 0) return <Redirect href="/debt-plan/compare" />;
  const saved =
    plan !== null && plan.strategy === shown.strategy && plan.extraCents === shown.extraCents;

  const extra = shown.extraCents + data.rolloverCents;
  const result = runStrategy(data.debts, shown.strategy, extra, data.currentMonth);
  const info = strategyInfo(shown.strategy);
  const label = (p: { strategy: DebtStrategy; extraCents: number }) =>
    p.extraCents > 0
      ? `${strategyInfo(p.strategy).name} · +${formatMoney(p.extraCents, { whole: true })}`
      : `${strategyInfo(p.strategy).name} plan`;
  // Short, so it fits between Back and Change: "Snowball · +$200".
  const title = label(shown);
  const header = previewing ? (
    <NavHeader
      title={title}
      left={{ label: 'Back', onPress: () => goBack('/debt-plan/compare') }}
    />
  ) : (
    <NavHeader
      title={title}
      left={{ label: 'Back', onPress: () => goBack('/') }}
      right={{ label: 'Change', onPress: () => router.dismissTo('/debt-plan/compare') }}
    />
  );

  function save() {
    if (!shown || !data) return;
    saveDebtPlan(hid, {
      strategy: shown.strategy,
      extraCents: shown.extraCents,
      startedOn: data.plan?.startedOn ?? data.today,
    }).catch(reportWriteError('saveDebtPlan'));
    showToast('Payoff plan saved', 'Home now counts down to your next win.');
    router.dismissTo('/');
  }

  function confirmDelete() {
    Alert.alert(
      'Delete your payoff plan?',
      'The plan goes away. Your debts and payments stay. You can make a new plan any time.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            deleteDebtPlan(hid).catch(reportWriteError('deleteDebtPlan'));
            showToast('Payoff plan deleted');
            goBack('/');
          },
        },
      ],
    );
  }

  if (!result) {
    return (
      <Screen>
        {header}
        <Card tone="amber" style={styles.stuck}>
          <AppText variant="bodyStrong">Your payments don’t get ahead of the interest yet.</AppText>
          <AppText>Add a little extra each month and the plan starts moving.</AppText>
        </Card>
        <Button label="Change the plan" onPress={() => router.dismissTo('/debt-plan/compare')} />
        {saved ? <Button variant="text" label="Delete plan" onPress={confirmDelete} /> : null}
      </Screen>
    );
  }

  const focus = result.order[0];
  const next = nextWinText(result, extra, data.currentMonth);
  const segments = debtSegments(
    data.accounts,
    data.entries,
    result.order.map((d) => d.account.id),
  );
  const count = result.order.length;

  return (
    <Screen
      footer={
        saved ? (
          <View style={styles.footer}>
            <Button
              label="Log a payment"
              accessibilityHint={`Opens Quick add on Debt with ${focus.account.name} picked`}
              onPress={() =>
                router.push({
                  pathname: '/add',
                  params: { kind: 'debt', account: focus.account.id },
                })
              }
            />
            <Button
              variant="text"
              label="Delete plan"
              accessibilityHint="Asks first. Your debts and payments stay."
              onPress={confirmDelete}
            />
          </View>
        ) : (
          <Button
            label="Save this plan"
            accessibilityHint="Saves this payoff plan. Home then shows your next win."
            onPress={save}
          />
        )
      }
    >
      {header}

      <Card tone="green" style={styles.hero}>
        <View style={large ? styles.heroTopStacked : styles.heroTop}>
          <AppText variant="caption" color="onGreenMuted" style={large ? undefined : styles.flex}>
            Debt-free date
          </AppText>
          <AppText variant="h1" color="white" accessibilityRole="header">
            {formatMonth(result.debtFreeMonth, 'MMM yyyy')}
          </AppText>
        </View>
        <AppText color="white">
          Next win:{' '}
          <AppText variant="bodyStrong" color="harvest">
            {next.win}
          </AppText>
          . {next.then}
        </AppText>
        <DebtSegments
          segments={segments}
          onGreen
          label={`${count === 1 ? '1 debt' : `${count} debts`} left, ${info.rule.toLowerCase()}`}
        />
        <AppText variant="caption" color="onGreenMuted">
          {count === 1 ? '1 debt' : `${count} debts`}, {info.rule.toLowerCase()}
        </AppText>
      </Card>

      <AppText variant="h2" accessibilityRole="header">
        Order and payoff month
      </AppText>
      <Card flush>
        {result.order.map((debt, i) => (
          <OrderRow
            key={debt.account.id}
            debt={debt}
            place={i + 1}
            focusCents={i === 0 ? focusPayment(result, extra) : null}
            divider={i > 0}
            large={large}
          />
        ))}
      </Card>
      <AppText variant="caption" color="inkMuted">
        When a debt is paid off, its payment rolls into the next one, so the plan speeds up.
      </AppText>
      {!saved && plan ? (
        <AppText variant="caption" color="amberInk">
          Saving replaces your current plan ({label(plan)}).
        </AppText>
      ) : null}
    </Screen>
  );
}

function OrderRow({
  debt,
  place,
  focusCents,
  divider,
  large,
}: {
  debt: OrderedDebt;
  place: number;
  /** Set on the debt to focus on now: what it gets each month. */
  focusCents: number | null;
  divider: boolean;
  large: boolean;
}) {
  const { account } = debt;
  const rate = account.interestRate ? `${account.interestRate}% · ` : '';
  const detail =
    focusCents !== null
      ? `Focus now · ${formatMoney(focusCents, { whole: true })} a month`
      : `${rate}${formatMoney(debt.monthlyCents, { whole: true })} a month`;
  const month = formatMonth(debt.payoffMonth, 'MMM yyyy');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${place}. ${account.name}, ${detail}, ${formatMoney(debt.balanceCents)} left, paid off ${month}`}
      accessibilityHint="Opens this debt"
      onPress={() => router.push({ pathname: '/debts/[id]', params: { id: account.id } })}
      style={({ pressed }) => [styles.row, divider && styles.divider, pressed && styles.pressed]}
    >
      <View style={[styles.place, focusCents !== null && styles.placeFocus]}>
        <AppText variant="bodyStrong" color={focusCents !== null ? 'amberInk' : 'inkMuted'}>
          {place}
        </AppText>
      </View>
      <View style={styles.flex}>
        <AppText variant="bodyStrong">{account.name}</AppText>
        <AppText variant="caption" color={focusCents !== null ? 'amberInk' : 'inkMuted'}>
          {detail}
        </AppText>
        {large ? (
          <AppText variant="caption" color="inkMuted">
            {formatMoney(debt.balanceCents, { whole: true })} · {month}
          </AppText>
        ) : null}
      </View>
      {large ? null : (
        <View style={styles.right}>
          <Money cents={debt.balanceCents} whole variant="bodyStrong" />
          <AppText variant="caption" color="inkMuted">
            {month}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  hero: { gap: space.sm },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  heroTopStacked: { gap: space.xs },
  stuck: { gap: space.xs },
  footer: { gap: space.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 64,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
  pressed: { opacity: 0.7 },
  place: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    backgroundColor: colors.track,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeFocus: { backgroundColor: colors.amberWash },
  right: { alignItems: 'flex-end', gap: 2 },
});
