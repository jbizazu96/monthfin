import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, LoadingScreen, Money, NavHeader, Screen } from '@/components';
import { confirmDanger } from '@/lib/dialog';
import { deleteDebtPlan, reportWriteError, saveDebtPlan } from '@/lib/firebase';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { decimalMark, formatMoney, formatMonth } from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { AskCoachButton } from '@/features/coach/AskCoachButton';
import { useHousehold } from '@/lib/session';
import { showToast } from '@/lib/toast';
import { colors, radius, space } from '@/theme';
import type { DebtStrategy } from '@/types';

import { DebtSegments } from './DebtSegments';
import { PlanStepsCard } from './PlanStepsCard';
import {
  debtSegments,
  focusPayment,
  nextWinText,
  planSteps,
  runStrategy,
  strategyInfo,
  type OrderedDebt,
  payoffQuestions,
} from './logic';
import { useDebtPlanData } from './useDebtPlanData';
import { t, useT } from '@/lib/i18n';

/**
 * Debt payoff plan, "Your payoff order" (B2). Two ways in:
 * - From "Use …" on the compare page, with `strategy` and `extra` params: a preview. Nothing is
 *   saved until "Save this plan" (Josue's rule: the family creates the plan on purpose).
 *   Back returns to the compare page.
 * - Without params (the saved plan's card, Home's "Next win"): the saved plan, with "Change".
 * The debt to focus on now is highlighted; the hero names the next win and where its money goes.
 */
export function PayoffOrderScreen() {
  useT();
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
      ? t('debtPlan.labelExtra', {
          name: strategyInfo(p.strategy).name,
          amount: formatMoney(p.extraCents, { whole: true }),
        })
      : t('debtPlan.labelPlan', { name: strategyInfo(p.strategy).name });
  // Short, so it fits between Back and Change: "Snowball · +$200".
  const title = label(shown);
  const header = previewing ? (
    <NavHeader
      title={title}
      left={{ label: t('common.back'), onPress: () => goBack('/debt-plan/compare') }}
    />
  ) : (
    <NavHeader
      title={title}
      left={{ label: t('common.back'), onPress: () => goBack('/') }}
      right={{ label: t('debtPlan.change'), onPress: () => router.dismissTo('/debt-plan/compare') }}
    />
  );

  function save() {
    if (!shown || !data) return;
    saveDebtPlan(hid, {
      strategy: shown.strategy,
      extraCents: shown.extraCents,
      startedOn: data.plan?.startedOn ?? data.today,
    }).catch(reportWriteError('saveDebtPlan'));
    showToast(t('debtPlan.saved'), t('debtPlan.savedBody'));
    router.dismissTo('/');
  }

  function confirmDelete() {
    confirmDanger({
      title: t('debtPlan.deleteTitle'),
      message: t('debtPlan.deleteBody'),
      onConfirm: () => {
        deleteDebtPlan(hid).catch(reportWriteError('deleteDebtPlan'));
        showToast(t('debtPlan.deleted'));
        goBack('/');
      },
    });
  }

  if (!result) {
    return (
      <Screen>
        {header}
        <Card tone="amber" style={styles.stuck}>
          <AppText variant="bodyStrong">{t('debtPlan.stuckTitle')}</AppText>
          <AppText>{t('debtPlan.stuckBody')}</AppText>
        </Card>
        <Button
          label={t('debtPlan.changePlan')}
          onPress={() => router.dismissTo('/debt-plan/compare')}
        />
        {saved ? (
          <Button variant="dangerText" label={t('debtPlan.deletePlan')} onPress={confirmDelete} />
        ) : null}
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
      floatFooter
      floating={
        <AskCoachButton
          title={t('debtPlan.askCoach')}
          questions={payoffQuestions({
            kind: 'order',
            strategy: shown.strategy,
            extraCents: shown.extraCents,
            debtFreeMonth: result.debtFreeMonth,
            focusName: focus.account.name,
          })}
        />
      }
      footer={
        saved ? (
          <View style={styles.footer}>
            <Button
              label={t('debtPlan.logPayment')}
              accessibilityHint={t('debtPlan.logHint', { name: focus.account.name })}
              onPress={() =>
                router.push({
                  pathname: '/add',
                  params: { kind: 'debt', account: focus.account.id },
                })
              }
            />
            <Button
              variant="dangerText"
              label={t('debtPlan.deletePlan')}
              accessibilityHint={t('debtPlan.deleteHint')}
              onPress={confirmDelete}
            />
          </View>
        ) : (
          <Button
            label={t('debtPlan.savePlan')}
            accessibilityHint={t('debtPlan.saveHint')}
            onPress={save}
          />
        )
      }
    >
      {header}

      <Card tone="green" style={styles.hero}>
        <View style={large ? styles.heroTopStacked : styles.heroTop}>
          <AppText variant="caption" color="onGreenMuted" style={large ? undefined : styles.flex}>
            {t('debtPlan.freeDate')}
          </AppText>
          <AppText variant="h1" color="white" accessibilityRole="header">
            {formatMonth(result.debtFreeMonth, 'MMM yyyy')}
          </AppText>
        </View>
        <AppText color="white">
          {t('debtPlan.nextWin')}{' '}
          <AppText variant="bodyStrong" color="harvest">
            {next.win}
          </AppText>
          . {next.then}
        </AppText>
        <DebtSegments
          segments={segments}
          onGreen
          label={t('debtPlan.debtsLeft', {
            debts: t('debtPlan.debts', { count }),
            rule: info.rule.toLowerCase(),
          })}
        />
        <AppText variant="caption" color="onGreenMuted">
          {t('debtPlan.debtsRule', {
            debts: t('debtPlan.debts', { count }),
            rule: info.rule.toLowerCase(),
          })}
        </AppText>
      </Card>

      <PlanStepsCard
        steps={planSteps(result, extra, data.currentMonth)}
        totalCents={result.order.reduce((sum, d) => sum + d.monthlyCents, 0) + extra}
        debtFreeMonth={result.debtFreeMonth}
      />

      <AppText variant="h2" accessibilityRole="header">
        {t('debtPlan.order')}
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
            preview={
              previewing && !saved
                ? { strategy: shown.strategy, extra: String(shown.extraCents) }
                : undefined
            }
          />
        ))}
      </Card>
      <AppText variant="caption" color="inkMuted">
        {t('debtPlan.rollNote')}
      </AppText>
      {!saved && plan ? (
        <AppText variant="caption" color="amberInk">
          {t('debtPlan.replaces', { plan: label(plan) })}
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
  preview,
}: {
  debt: OrderedDebt;
  place: number;
  /** Set on the debt to focus on now: what it gets each month. */
  focusCents: number | null;
  divider: boolean;
  large: boolean;
  /** Set while previewing: the plan the debt page should follow. */
  preview: { strategy: string; extra: string } | undefined;
}) {
  const { account } = debt;
  const rate = account.interestRate
    ? t('debtPlan.rate', { rate: String(account.interestRate).replace('.', decimalMark()) })
    : '';
  const detail =
    focusCents !== null
      ? t('debtPlan.focusNow', { amount: formatMoney(focusCents, { whole: true }) })
      : rate + t('debtPlan.aMonth', { amount: formatMoney(debt.monthlyCents, { whole: true }) });
  const month = formatMonth(debt.payoffMonth, 'MMM yyyy');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('debtPlan.rowLabel', {
        place,
        name: account.name,
        detail,
        amount: formatMoney(debt.balanceCents),
        month,
      })}
      accessibilityHint={t('debtPlan.opensDebt')}
      // A preview isn't saved yet, so the debt page is told which plan to follow.
      onPress={() =>
        router.push({ pathname: '/debts/[id]', params: { id: account.id, ...preview } })
      }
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
