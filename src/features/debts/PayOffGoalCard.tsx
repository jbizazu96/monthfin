import { CircleAlert, CircleCheck, Target, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card } from '@/components';
import { reportWriteError, setDebtPayment, setGoalDate } from '@/lib/firebase';
import { showDialog } from '@/lib/dialog';
import { t, useT } from '@/lib/i18n';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { formatMoney, monthInText } from '@/lib/money';
import { colors, radius, sizes, space } from '@/theme';
import type { Account, Cents, DateKey, Goal, MonthKey, RecurringItem } from '@/types';

import type { PayOffGoalPlan } from './goalPlan';

/**
 * The debt page's pay-off goal card (Josue's request): the goal's month next to when the debt is
 * really gone, what each month needs to make the goal, the interest that saves, whether it fits
 * the money usually left, and three ways to line them up again (each asks first).
 */
export function PayOffGoalCard({
  hid,
  uid,
  account,
  goal,
  plan,
  paceKind,
  planName,
  setCents,
  repeat,
  remind,
  next,
  onDelete,
}: {
  hid: string;
  uid: string;
  account: Account;
  goal: Goal;
  plan: PayOffGoalPlan;
  /** Where the pace comes from: what was really paid lately, the set payment, or the plan. */
  paceKind: 'real' | 'set' | 'plan';
  planName: string;
  /** The debt's set monthly payment (repeating payment, else the minimum). */
  setCents: Cents;
  repeat: RecurringItem | undefined;
  remind: boolean;
  /** When a new repeating payment would first be due. */
  next: { dueDay: number; nextDate: DateKey };
  onDelete: () => void;
}) {
  useT();
  const large = useLargeText();
  const money = (cents: Cents) => formatMoney(cents, { whole: true });
  const month = (key: MonthKey) => monthInText(key, 'MMM yyyy');
  const name = account.name;
  const behind = !plan.onTrack;

  // What the set payment becomes: on the plan, this debt's share grows by the difference;
  // otherwise the payment itself becomes the amount.
  const newSet = (target: Cents) =>
    paceKind === 'plan' ? setCents + Math.max(0, target - plan.paceCents) : target;
  // Already set high enough, but what was paid lately still lags (it catches up month by month).
  const settled = behind && !plan.goalPassed && paceKind === 'real' && setCents >= plan.neededCents;

  function payNeeded() {
    const cents = newSet(plan.neededCents);
    showDialog({
      title: t('debtGoal.payTitle', { amount: money(cents), name }),
      message: [
        t('debtGoal.payBody', {
          from: money(setCents),
          to: money(cents),
          name,
          month: month(plan.goalMonth),
        }),
        plan.interestSavedCents
          ? t('debtGoal.paySaves', { amount: money(plan.interestSavedCents) })
          : '',
        t('debtGoal.changeLater'),
      ]
        .filter(Boolean)
        .join(' '),
      tone: 'question',
      confirm: {
        label: t('goals.changeIt'),
        onPress: () =>
          setDebtPayment(hid, account, cents, repeat, { uid, remind, next }).catch(
            reportWriteError('setDebtPayment'),
          ),
      },
      cancel: { label: t('common.cancel') },
      dismissible: true,
    });
  }

  function movePace() {
    if (!plan.paceMonth) return;
    const to = plan.paceMonth;
    showDialog({
      title: t('debtGoal.moveTitle', { month: month(to) }),
      message: t('debtGoal.moveBody', {
        amount: money(plan.paceCents),
        name,
        month: month(to),
      }),
      tone: 'question',
      confirm: {
        label: t('goals.changeIt'),
        onPress: () => setGoalDate(hid, goal.id, to).catch(reportWriteError('setGoalDate')),
      },
      cancel: { label: t('common.cancel') },
      dismissible: true,
    });
  }

  function middleWay() {
    if (!plan.middle) return;
    const { month: to } = plan.middle;
    const cents = newSet(plan.middle.cents);
    showDialog({
      title: t('debtGoal.middleTitle', { amount: money(cents), month: month(to) }),
      message: [
        t('debtGoal.middleBody', {
          from: money(setCents),
          to: money(cents),
          left: money(plan.freeCents ?? 0),
          month: month(to),
        }),
        t('debtGoal.changeLater'),
      ].join(' '),
      tone: 'question',
      confirm: {
        label: t('goals.changeIt'),
        onPress: () => {
          setDebtPayment(hid, account, cents, repeat, { uid, remind, next }).catch(
            reportWriteError('setDebtPayment'),
          );
          setGoalDate(hid, goal.id, to).catch(reportWriteError('setGoalDate'));
        },
      },
      cancel: { label: t('common.cancel') },
      dismissible: true,
    });
  }

  const paceText = (() => {
    const amount = money(plan.paceCents);
    const where =
      paceKind === 'plan'
        ? t('debtGoal.paceWithPlan', { plan: planName, amount })
        : paceKind === 'real'
          ? t('debtGoal.paceReal', { amount })
          : t('debtGoal.paceSet', { amount });
    if (!plan.paceMonth) {
      return `${where} ${t('debtGoal.never', { least: money(plan.smallestCents ?? 0) })}`;
    }
    const late = plan.monthsLate ?? 0;
    const when =
      late > 0
        ? t('debtGoal.late', { month: month(plan.paceMonth), count: late })
        : late < 0
          ? t('debtGoal.early', { month: month(plan.paceMonth), count: -late })
          : t('debtGoal.onTime', { month: month(plan.paceMonth) });
    return `${where} ${when}`;
  })();

  const fitText = (() => {
    if (!behind || plan.goalPassed || settled || plan.freeCents === null) return null;
    if (plan.freeCents <= 0) return t('debtGoal.noLeft');
    return plan.fits
      ? t('debtGoal.fits', { amount: money(plan.freeCents) })
      : t('debtGoal.noFit', { amount: money(plan.freeCents) });
  })();

  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        {large ? null : <RoundIcon icon={Target} />}
        <View style={styles.flex}>
          <AppText variant="h2" accessibilityRole="header">
            {t('debtGoal.title', { month: month(plan.goalMonth) })}
          </AppText>
          <AppText variant="caption" color="inkMuted">
            {goal.name}
          </AppText>
        </View>
      </View>

      <View style={[styles.status, behind ? styles.statusBehind : styles.statusOk]}>
        {large ? null : behind ? (
          <CircleAlert
            size={sizes.iconSmall}
            color={colors.amberInk}
            strokeWidth={sizes.iconStroke}
          />
        ) : (
          <CircleCheck
            size={sizes.iconSmall}
            color={colors.evergreen}
            strokeWidth={sizes.iconStroke}
          />
        )}
        <AppText variant="caption" color={behind ? 'amberInk' : 'evergreen'} style={styles.flex}>
          {paceText}
        </AppText>
      </View>

      {behind && plan.goalPassed ? (
        <AppText variant="caption" color="inkMuted">
          {t('debtGoal.passed', { amount: money(plan.neededCents) })}
        </AppText>
      ) : null}

      {settled ? (
        <AppText variant="caption" color="inkMuted">
          {t('debtGoal.settled', { amount: money(setCents), month: month(plan.goalMonth) })}
        </AppText>
      ) : null}

      {behind && !plan.goalPassed && !settled ? (
        <View style={styles.facts}>
          <Fact
            label={t('debtGoal.needs', { month: month(plan.goalMonth) })}
            value={t('debtGoal.aMonth', { amount: money(plan.neededCents) })}
            note={
              plan.moreCents > 0 ? t('debtGoal.more', { amount: money(plan.moreCents) }) : undefined
            }
            large={large}
          />
          {plan.interestSavedCents ? (
            <Fact
              label={t('debtGoal.interest')}
              value={t('debtGoal.about', { amount: money(plan.interestSavedCents) })}
              large={large}
            />
          ) : null}
          {fitText ? (
            <AppText variant="caption" color="inkMuted">
              {fitText}
            </AppText>
          ) : null}
        </View>
      ) : null}

      {behind && !settled ? (
        <View style={styles.choices}>
          {!plan.goalPassed ? (
            <Button
              variant="secondary"
              label={t('debtGoal.payButton', { amount: money(newSet(plan.neededCents)) })}
              onPress={payNeeded}
            />
          ) : null}
          {plan.middle ? (
            <Button
              variant="secondary"
              label={t('debtGoal.middleButton', {
                amount: money(newSet(plan.middle.cents)),
                month: month(plan.middle.month),
              })}
              onPress={middleWay}
            />
          ) : null}
          {plan.paceMonth ? (
            <Button
              variant="secondary"
              label={t('debtGoal.moveButton', { month: month(plan.paceMonth) })}
              onPress={movePace}
            />
          ) : null}
        </View>
      ) : null}

      <Button
        variant="dangerText"
        label={t('debt.deleteGoal')}
        accessibilityHint={t('debt.deleteGoalHint')}
        onPress={onDelete}
      />
    </Card>
  );
}

function Fact({
  label,
  value,
  note,
  large,
}: {
  label: string;
  value: string;
  note?: string;
  large: boolean;
}) {
  return (
    <View style={[styles.fact, large && styles.factStacked]} accessible>
      <View style={large ? undefined : styles.flex}>
        <AppText variant="caption" color="inkMuted">
          {label}
        </AppText>
        {note ? (
          <AppText variant="caption" color="inkMuted">
            {note}
          </AppText>
        ) : null}
      </View>
      <AppText variant="bodyStrong">{value}</AppText>
    </View>
  );
}

function RoundIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <View style={styles.roundIcon} importantForAccessibility="no-hide-descendants">
      <Icon size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  status: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.md,
  },
  statusOk: { backgroundColor: colors.mintWash },
  statusBehind: { backgroundColor: colors.amberWash },
  facts: { gap: space.sm },
  fact: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  factStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: space.xs },
  choices: { gap: space.sm },
  roundIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.mintWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
