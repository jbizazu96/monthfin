import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  CalendarCheck,
  CircleCheck,
  CreditCard,
  Flag,
  Landmark,
  Percent,
  Target,
  TrendingDown,
  type LucideIcon,
} from 'lucide-react-native';
import { useCallback, useState } from 'react';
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
import {
  useAccounts,
  useBalanceEntries,
  useGoals,
  useRecurring,
  useReminderSettings,
} from '@/lib/firebase';
import { pageOf } from '@/lib/hooks/usePaged';
import {
  debtBalanceHistory,
  decimalMark,
  formatMoney,
  formatMonth,
  isAutoInterest,
  monthInText,
  nextMilestone,
  originalDebt,
  paidOffShare,
  paidSince,
  projectBalances,
  parseDateKey,
  toDateKey,
  toMonthKey,
  progressPercent,
} from '@/lib/money';
import { AskCoachButton } from '@/features/coach/AskCoachButton';
import { CountUpMoney } from '@/features/home/CountUpMoney';
import { GoalRing } from '@/features/home/GoalRing';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { usePurchaseMoney } from '@/features/purchase/usePurchaseMoney';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';

import { debtInPlan, payoffQuestions, runStrategy, strategyInfo } from '@/features/debtPlan/logic';
import { useDebtPlanData } from '@/features/debtPlan/useDebtPlanData';
import type { DebtStrategy } from '@/types';

import { BalanceChart } from './BalanceChart';
import { freeMonthAt, payOffGoalPlan } from './goalPlan';
import {
  balanceMonths,
  debtPace,
  monthlyPayment,
  paidSinceDate,
  debtHistory,
  repeatFrom,
  repeatingPayment,
  shortDate,
  whatIfs,
} from './logic';
import { PayOffGoalCard } from './PayOffGoalCard';
import { t, useT } from '@/lib/i18n';

/**
 * Mockup 18: Debt detail, opened from Activity. What's left, how it went down this year, when
 * it will be paid off (and how much sooner paying a bit more would make it), recent payments,
 * and "Log a payment", which opens Quick add on Debt with this debt picked.
 */
export function DebtScreen() {
  useT();
  // `strategy` and `extra`: opened from a payoff plan being previewed (not saved yet).
  const params = useLocalSearchParams<{ id: string; strategy?: string; extra?: string }>();
  const id = params.id ?? '';
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const accounts = useAccounts(hid);
  const entries = useBalanceEntries(hid);
  const recurring = useRecurring(hid);
  const goals = useGoals(hid);
  const planData = useDebtPlanData(hid);
  const money = usePurchaseMoney(hid);
  const reminders = useReminderSettings(session?.user.uid ?? '');
  // The green card's buttons: null = follow the payoff plan (when there is one), else that
  // extra amount on this debt alone.
  const [extra, setExtra] = useState<number | null>(null);
  // Payments, newest first: 10 at a time.
  const [pages, setPages] = useState(1);
  const large = useLargeText();
  // Each time the page comes into view, the balance counts up again (like Home and Activity).
  const [visits, setVisits] = useState(0);
  useFocusEffect(useCallback(() => setVisits((n) => n + 1), []));

  if (!session) return null;
  if (!accounts || !entries || !planData) return <LoadingScreen />;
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
  // What it really gets a month: the average paid lately, else its set payment (new debt).
  const pace = debtPace(account, entries, recurring ?? [], currentMonth);
  const monthly = pace.cents;
  const options = whatIfs(balance, account.interestRate, monthly, currentMonth);
  const chosen = options.find((o) => o.extraCents === (extra ?? 0)) ?? options[0];

  // The payoff plan: the preview it was opened from, else the saved one. The page follows it
  // (date, text, dotted line) until one of the "this debt alone" amounts is tapped.
  const previewing = params.strategy === 'snowball' || params.strategy === 'avalanche';
  const plan = previewing
    ? {
        strategy: params.strategy as DebtStrategy,
        extraCents: Math.max(0, Math.round(Number(params.extra) || 0)),
      }
    : planData.plan;
  const planExtra = plan ? plan.extraCents + planData.rolloverCents : 0;
  const planResult = plan
    ? runStrategy(planData.debts, plan.strategy, planExtra, currentMonth)
    : null;
  const inPlan = planResult ? debtInPlan(planResult, account.id, planExtra) : null;
  const followPlan = inPlan !== null && extra === null;
  const planName = plan ? strategyInfo(plan.strategy).name : '';

  // What's ahead: the plan's line, or this debt alone at the amount picked; dotted down to $0.
  const ahead = followPlan
    ? inPlan.ahead
    : chosen.month
      ? projectBalances(balance, account.interestRate, chosen.monthlyCents)
      : [];
  const endMonth = followPlan ? inPlan.payoffMonth : chosen.month;
  const original = originalDebt(account, entries);
  const share = paidOffShare(account, entries);
  const percent = progressPercent(share);
  const milestone = nextMilestone(share, original);
  // Payments and the interest MonthFin added each month, newest first.
  const allPayments = debtHistory(entries, account.id);
  const payments = pageOf(allPayments, pages);
  // Its pay-off goal, if there is one (Home opens this page from that goal).
  const goal = (goals ?? []).find((g) => g.type === 'pay_off' && g.accountId === account.id);
  const sinceLabel = since.endsWith('-01-01')
    ? t('debt.sinceJanuary')
    : monthInText(toMonthKey(parseDateKey(since)), 'MMMM');
  const DebtIcon = account.type === 'credit_card' ? CreditCard : Landmark;
  // The goal next to the debt's own pace: the plan's amount while a plan is followed, else
  // what's really been paid lately (or the set payment for a new debt).
  const goalPlan =
    goal && balance > 0
      ? payOffGoalPlan({
          balanceCents: balance,
          apr: account.interestRate,
          paceCents: inPlan ? inPlan.nowCents : monthly,
          paceMonth: inPlan
            ? inPlan.payoffMonth
            : freeMonthAt(balance, account.interestRate, monthly, currentMonth),
          goalMonth: goal.targetDate,
          currentMonth,
          freeCents: money ? money.usualLeftCents - money.committedCents : null,
        })
      : null;
  const deleteGoal = () => {
    if (!goal) return;
    confirmDeleteGoal(hid, goal, {
      goals: goals ?? [],
      accounts,
      entries,
      recurring: recurring ?? [],
    });
  };

  return (
    <Screen
      floatFooter
      backdrop={<WashBackdrop color={colors.mintWash} />}
      floating={
        <AskCoachButton
          title={t('debtPlan.askCoachDebt')}
          questions={payoffQuestions({
            kind: 'debt',
            name: account.name,
            balanceCents: balance,
            ratePercent: account.interestRate ?? null,
            monthlyCents: monthly,
            payoffMonth: endMonth ?? null,
            planName: followPlan ? planName : null,
            goal:
              goalPlan && !goalPlan.onTrack && !goalPlan.goalPassed
                ? { month: goalPlan.goalMonth, neededCents: goalPlan.neededCents }
                : null,
          })}
        />
      }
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

      <Rise order={0}>
        <Card tone="green" style={styles.hero}>
          <HeroGradient />
          <View style={styles.heroTop}>
            <View style={styles.heroIcon} importantForAccessibility="no-hide-descendants">
              <DebtIcon size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
            </View>
            <View style={styles.flex}>
              <AppText variant="bodyStrong" color="white" accessibilityRole="header">
                {account.name}
              </AppText>
              {account.interestRate ? (
                <AppText variant="caption" color="onGreenMuted">
                  {t('debt.rate', {
                    rate: String(account.interestRate).replace('.', decimalMark()),
                  })}
                </AppText>
              ) : null}
            </View>
          </View>
          <View>
            <AppText variant="caption" color="onGreenMuted">
              {t('debt.leftToPay')}
            </AppText>
            <CountUpMoney
              key={visits}
              cents={balance}
              variant="display"
              color="white"
              accessibilityLabel={t('debt.left', { amount: formatMoney(balance) })}
            />
          </View>
          {paid > 0 ? (
            <View style={styles.paidChip}>
              <TrendingDown
                size={sizes.iconSmall}
                color={colors.evergreen}
                strokeWidth={sizes.iconStroke}
              />
              <AppText variant="label" color="evergreen" style={styles.shrink}>
                {t('debt.paidSince', {
                  amount: formatMoney(paid, { whole: true }),
                  month: sinceLabel,
                })}
              </AppText>
            </View>
          ) : null}
        </Card>
      </Rise>

      {original > 0 ? (
        <Rise order={1}>
          <Card style={[styles.progressCard, large && styles.progressStacked]}>
            <GoalRing share={share} size={76} track={colors.track}>
              <AppText variant="bodyStrong" color="evergreen">
                {percent}%
              </AppText>
            </GoalRing>
            <View
              style={large ? styles.progressText : [styles.flex, styles.progressText]}
              accessible
              accessibilityLabel={`${t('debt.progress')}. ${t('debt.percentPaidOff', { percent })}`}
            >
              <AppText variant="h2">{t('debt.progress')}</AppText>
              <AppText variant="caption" color="inkMuted">
                {t('debt.paidOfTotal', {
                  paid: formatMoney(Math.max(0, original - balance), { whole: true }),
                  total: formatMoney(original, { whole: true }),
                })}
              </AppText>
              <View style={[styles.milestone, !milestone && styles.milestoneDone]}>
                <Flag
                  size={14}
                  color={milestone ? colors.amberInk : colors.evergreen}
                  strokeWidth={sizes.iconStroke}
                />
                <AppText
                  variant="caption"
                  color={milestone ? 'amberInk' : 'evergreen'}
                  style={styles.shrink}
                >
                  {milestone
                    ? t('debt.nextMilestone', {
                        percent: milestone.percent,
                        amount: formatMoney(milestone.awayCents, { whole: true }),
                      })
                    : t('debt.allPaidOff')}
                </AppText>
              </View>
            </View>
          </Card>
        </Rise>
      ) : null}

      {goal ? (
        <Rise order={2}>
          {goalPlan ? (
            <PayOffGoalCard
              hid={hid}
              uid={session.user.uid}
              account={account}
              goal={goal}
              plan={goalPlan}
              paceKind={inPlan ? 'plan' : pace.real ? 'real' : 'set'}
              planName={planName}
              setCents={monthlyPayment(account, recurring ?? [])}
              repeat={repeatingPayment(recurring ?? [], account.id)}
              remind={reminders?.bills ?? true}
              next={repeatFrom(toDateKey(new Date()))}
              onDelete={deleteGoal}
            />
          ) : (
            <Card style={[styles.goal, large && styles.goalStacked]}>
              {large ? null : <RoundIcon icon={Target} />}
              <View style={large ? undefined : styles.flex}>
                <AppText variant="bodyStrong">{t('debt.payOffGoal')}</AppText>
                <AppText variant="caption" color="inkMuted">
                  {t('debt.goalBy', {
                    name: goal.name,
                    month: monthInText(goal.targetDate, 'MMM yyyy'),
                  })}
                </AppText>
              </View>
              <Button
                variant="dangerText"
                label={t('debt.deleteGoal')}
                accessibilityHint={t('debt.deleteGoalHint')}
                onPress={deleteGoal}
              />
            </Card>
          )}
        </Rise>
      ) : null}
      <Rise order={3}>
        <Card style={styles.chartCard}>
          <View style={styles.row}>
            <RoundIcon icon={TrendingDown} />
            {/* The months go under the title, so a long title never gets squeezed. */}
            <View style={styles.flex}>
              <AppText variant="h2">
                {ahead.length > 0 ? t('debt.balanceAhead') : t('debt.balanceYear')}
              </AppText>
              <AppText variant="caption" color="inkMuted">
                {t('debt.fromTo', {
                  from: formatMonth(months[0], ahead.length > 0 ? 'MMM yyyy' : 'MMM'),
                  to:
                    ahead.length > 0 && endMonth
                      ? monthInText(endMonth, 'MMM yyyy')
                      : monthInText(currentMonth, 'MMM'),
                })}
              </AppText>
            </View>
          </View>
          {ahead.length > 0 && endMonth ? (
            <>
              <BalanceChart
                balances={history}
                ahead={ahead}
                label={t('debt.chartLabel', { name: account.name })}
                endText={t('debt.zeroBy', {
                  amount: formatMoney(0, { whole: true }),
                  month: formatMonth(endMonth, 'MMM yyyy'),
                })}
                accessibilityText={
                  followPlan
                    ? t('debt.aheadPlanLabel', {
                        name: account.name,
                        first: formatMoney(history[0] ?? 0, { whole: true }),
                        from: monthInText(months[0], 'MMMM yyyy'),
                        now: formatMoney(balance, { whole: true }),
                        plan: planName,
                        month: monthInText(endMonth, 'MMMM yyyy'),
                      })
                    : t('debt.aheadChartLabel', {
                        name: account.name,
                        first: formatMoney(history[0] ?? 0, { whole: true }),
                        from: monthInText(months[0], 'MMMM yyyy'),
                        now: formatMoney(balance, { whole: true }),
                        amount: formatMoney(chosen.monthlyCents, { whole: true }),
                        month: monthInText(endMonth, 'MMMM yyyy'),
                      })
                }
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
                    {followPlan
                      ? t('debt.withPlan', { plan: planName })
                      : t('debt.atAMonth', {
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
      </Rise>

      <Rise order={4}>
        <Card tone="green" style={styles.freeCard}>
          <HeroGradient />
          {balance <= 0 ? (
            <View style={styles.heroTop}>
              <View style={styles.heroIcon} importantForAccessibility="no-hide-descendants">
                <CircleCheck
                  size={sizes.icon}
                  color={colors.evergreen}
                  strokeWidth={sizes.iconStroke}
                />
              </View>
              <AppText variant="h2" color="white" style={styles.flex}>
                {t('debt.paidOffWell')}
              </AppText>
            </View>
          ) : (
            <>
              <View style={large ? styles.freeTopStacked : styles.heroTop}>
                <View style={styles.heroIcon} importantForAccessibility="no-hide-descendants">
                  <CalendarCheck
                    size={sizes.icon}
                    color={colors.evergreen}
                    strokeWidth={sizes.iconStroke}
                  />
                </View>
                <View style={large ? undefined : styles.flex}>
                  <AppText variant="caption" color="onGreenMuted">
                    {followPlan ? t('debt.withPlan', { plan: planName }) : t('debt.freeDate')}
                  </AppText>
                  <AppText variant="h1" color="white">
                    {endMonth ? formatMonth(endMonth, 'MMM yyyy') : t('debt.notYet')}
                  </AppText>
                </View>
              </View>
              <AppText color="white">
                {followPlan
                  ? inPlan.afterName === null
                    ? t('debt.planFirst', {
                        amount: formatMoney(inPlan.nowCents, { whole: true }),
                      })
                    : t('debt.planLater', {
                        place: inPlan.place,
                        amount: formatMoney(inPlan.nowCents, { whole: true }),
                        name: inPlan.afterName,
                      })
                  : freeText(chosen, options[0].monthlyCents, pace.real)}
              </AppText>
              {!followPlan && pace.real && monthly > 0 ? (
                <AppText variant="caption" color="onGreenMuted">
                  {t('debt.paceNote')}
                </AppText>
              ) : null}
              {inPlan ? (
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ checked: followPlan }}
                  accessibilityLabel={t('debt.withPlan', { plan: planName })}
                  onPress={() => setExtra(null)}
                  style={({ pressed }) => [
                    styles.chip,
                    styles.planChip,
                    followPlan && styles.chipSelected,
                    pressed && styles.pressed,
                  ]}
                >
                  <AppText variant="label" color="white">
                    {t('debt.withPlan', { plan: planName })}
                  </AppText>
                </Pressable>
              ) : null}
              {inPlan && options[0].monthlyCents > 0 ? (
                <AppText variant="caption" color="onGreenMuted">
                  {t('debt.orAlone')}
                </AppText>
              ) : null}
              {options[0].monthlyCents > 0 ? (
                <View
                  style={[styles.chips, large && styles.chipsStacked]}
                  accessibilityRole="radiogroup"
                >
                  {options.map((option) => {
                    const selected = !followPlan && option.extraCents === chosen.extraCents;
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
                          large && styles.chipStacked,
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
      </Rise>

      <Rise order={5}>
        <View style={styles.section}>
          <View style={styles.row}>
            <RoundIcon icon={CircleCheck} />
            <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
              {t('debt.payments')}
            </AppText>
          </View>
          {payments.length > 0 ? (
            <Card flush>
              {payments.map((entry, index) =>
                isAutoInterest(entry) ? (
                  // Interest MonthFin added: shown, not editable (it comes from the rate).
                  <View
                    key={entry.id}
                    accessible
                    accessibilityLabel={t('debt.interestLabel', {
                      date: shortDate(entry.date),
                      amount: formatMoney(entry.amountCents),
                    })}
                    style={[styles.payment, index > 0 && styles.divider]}
                  >
                    <View style={styles.payDot} importantForAccessibility="no-hide-descendants">
                      <Percent
                        size={sizes.iconSmall}
                        color={colors.amberInk}
                        strokeWidth={sizes.iconStroke}
                      />
                    </View>
                    <AppText style={styles.flex} color="inkMuted">
                      {t('debt.interestRow', { date: shortDate(entry.date) })}
                    </AppText>
                    <Money cents={entry.amountCents} signed />
                  </View>
                ) : (
                  <Pressable
                    key={entry.id}
                    accessibilityRole="button"
                    accessibilityLabel={t('debt.paymentLabel', {
                      date: shortDate(entry.date),
                      amount: formatMoney(entry.amountCents),
                    })}
                    accessibilityHint={t('debt.paymentHint')}
                    onPress={() =>
                      router.push({ pathname: '/entry/[id]', params: { id: entry.id } })
                    }
                    style={({ pressed }) => [
                      styles.payment,
                      index > 0 && styles.divider,
                      pressed && styles.rowPressed,
                    ]}
                  >
                    <View style={styles.payDot} importantForAccessibility="no-hide-descendants">
                      <CircleCheck
                        size={sizes.iconSmall}
                        color={colors.evergreen}
                        strokeWidth={sizes.iconStroke}
                      />
                    </View>
                    <AppText style={styles.flex}>
                      {entry.type === 'adjustment'
                        ? `${shortDate(entry.date)} · ${entry.note ?? t('entryTypes.adjustment')}`
                        : t('debt.payment', { date: shortDate(entry.date) })}
                    </AppText>
                    {/* A correction carries its own sign: up adds to what's left. */}
                    <Money
                      cents={entry.type === 'adjustment' ? entry.amountCents : -entry.amountCents}
                      signed
                    />
                  </Pressable>
                ),
              )}
              <ViewMore
                hidden={allPayments.length - payments.length}
                onPress={() => setPages(pages + 1)}
              />
            </Card>
          ) : (
            <Card style={styles.empty}>
              <AppText variant="caption" color="inkMuted" align="center">
                {t('debt.noPayments')}
              </AppText>
            </Card>
          )}
        </View>
      </Rise>
    </Screen>
  );
}

/** A small round icon at the start of a card's title, like Activity's. */
function RoundIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <View style={styles.roundIcon} importantForAccessibility="no-hide-descendants">
      <Icon size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
    </View>
  );
}

/** The sentence under the debt-free date, for the option picked. */
function freeText(
  chosen: { extraCents: number; month: string | null; monthsSooner: number },
  monthlyCents: number,
  real: boolean,
): string {
  if (monthlyCents <= 0) return real ? t('debt.noRecentPayments') : t('debt.addPayment');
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
  goalStacked: { flexDirection: 'column', alignItems: 'flex-start' },
  hero: { gap: space.md },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  freeTopStacked: { gap: space.sm },
  heroIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.harvest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paidChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs + 2,
    borderRadius: radius.pill,
    backgroundColor: colors.mintWash,
  },
  shrink: { flexShrink: 1 },
  progressStacked: { flexDirection: 'column', alignItems: 'flex-start' },
  progressText: { gap: space.xs },
  milestone: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
    backgroundColor: colors.amberWash,
  },
  milestoneDone: { backgroundColor: colors.mintWash },
  section: { gap: space.sm },
  empty: { paddingVertical: space.lg },
  roundIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.mintWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.mintWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  chartCard: { gap: space.md },
  progressCard: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  solid: { width: 18, height: 3, borderRadius: 2, backgroundColor: colors.evergreen },
  dashes: { flexDirection: 'row', gap: 3 },
  dash: { width: 4, height: 2, backgroundColor: colors.evergreen },
  freeCard: { gap: space.md },
  chips: { flexDirection: 'row', gap: space.sm },
  chipsStacked: { flexDirection: 'column' },
  chipStacked: { flex: 0, paddingVertical: space.sm },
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
  planChip: { flex: 0, paddingHorizontal: space.md },
  pressed: { opacity: 0.8 },
  payment: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 52,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
  rowPressed: { backgroundColor: colors.mintWash },
});
