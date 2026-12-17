import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, CheckRow, LoadingScreen, NavHeader, Screen } from '@/components';
import { reportWriteError, startPurchaseFund } from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import {
  addMonthsToKey,
  checkAffordability,
  formatMoney,
  formatMonth,
  monthsBetween,
  monthsToSave,
  readyMonth,
  savingMilestones,
} from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { showToast } from '@/lib/toast';
import { colors, radius, space } from '@/theme';

import {
  draftFromParams,
  monthlyFromSources,
  purchaseNumbers,
  purchaseSources,
  suggestTrims,
  trimmedPlan,
  type PurchaseParams,
} from './logic';
import { usePurchaseMoney } from './usePurchaseMoney';

/** Further out than this, the ready month is not worth naming. */
const FAR_MONTHS = 60;

/**
 * Big purchase planner, step 2 of 2 (A3): where the monthly amount comes from (money left
 * over, plus small optional trims to categories that usually use all their plan), the
 * milestones along the way, and "Start the fund", which makes it a savings goal on Home.
 */
export function FundScreen() {
  const params = useLocalSearchParams<PurchaseParams>();
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const today = useToday();
  const money = usePurchaseMoney(hid);
  const draft = draftFromParams(params);
  // Trims start on; turning one off is the family's choice.
  const [off, setOff] = useState<Record<string, boolean>>({});

  const numbers = draft ? purchaseNumbers(draft.plan) : null;
  const need =
    draft && money && numbers
      ? checkAffordability({
          saveCents: numbers.saveCents,
          months: monthsToSave(money.currentMonth, draft.month),
          usualLeftCents: money.usualLeftCents,
          committedCents: money.committedCents,
          paymentCents: numbers.paymentCents,
          runningCents: draft.plan.runningCents,
        })
      : null;
  const sources =
    money && need
      ? purchaseSources(
          need.monthlyCents,
          need.availableCents,
          suggestTrims({
            categories: money.categories,
            plan: money.nextPlan,
            summaries: money.summaries,
            currentMonth: money.currentMonth,
          }),
        )
      : null;
  const on = Object.fromEntries(
    (sources?.trims ?? []).map((t) => [t.categoryId, !off[t.categoryId]]),
  );
  const monthly = sources ? monthlyFromSources(sources, on) : 0;
  const ready =
    money && numbers ? readyMonth(numbers.saveCents, monthly, money.currentMonth) : null;

  /** Save the goal (and any trims). False, with nothing saved, if there's no monthly amount. */
  function write(): boolean {
    if (!draft || !money || !numbers || !sources || !ready || monthly <= 0) return false;
    const nextMonth = addMonthsToKey(money.currentMonth, 1);
    const plan = trimmedPlan(money.nextPlan, sources.trims, on);
    startPurchaseFund(
      hid,
      {
        name: draft.name,
        type: 'save',
        targetCents: numbers.saveCents,
        // When it's really ready (later than hoped if a trim is off).
        targetDate: ready > draft.month ? ready : draft.month,
        monthlyCents: monthly,
        purchase: draft.plan,
      },
      today,
      plan ? { month: nextMonth, plannedCents: plan } : null,
    ).catch(reportWriteError('startPurchaseFund'));
    return true;
  }

  const dirty = Object.values(off).some(Boolean);
  const allowLeaving = useUnsavedChanges(dirty, write, {
    title: 'Start this fund?',
    message: 'YES starts it with your choices. NO lets it go.',
  });

  function start() {
    if (!write()) return;
    allowLeaving();
    showToast(
      `${draft?.name ?? 'Your'} fund started`,
      'It’s on Home. Every deposit moves it closer.',
    );
    router.dismissTo('/');
  }

  if (!session) return null;
  if (!draft || !numbers) {
    return (
      <Screen>
        <NavHeader left={{ label: 'Back', onPress: () => goBack('/') }} />
        <AppText>This plan is missing something. Start again from Home.</AppText>
      </Screen>
    );
  }
  if (!money || !sources || !need) return <LoadingScreen />;

  const whole = (c: number) => formatMoney(c, { whole: true });
  const late = ready !== null && ready > draft.month;
  const milestones = savingMilestones(numbers.saveCents, monthly, money.currentMonth);
  // Month names alone are enough within a year; further out they need the year.
  const sameYear = milestones.every((m) => monthsBetween(money.currentMonth, m.month) <= 12);

  return (
    <Screen
      footer={
        <>
          {monthly <= 0 ? (
            <AppText color="amberInk" align="center" accessibilityLiveRegion="polite">
              There’s nothing left over to set aside yet. Turn a trim on, or plan a later month.
            </AppText>
          ) : null}
          <Button label="Start the fund" onPress={start} disabled={monthly <= 0} />
        </>
      }
    >
      <NavHeader title="Step 2 of 2" left={{ label: 'Back', onPress: () => goBack('/') }} />
      <View style={styles.intro}>
        <AppText variant="h1" accessibilityRole="header">
          Where {whole(monthly)} comes from
        </AppText>
        <AppText color="inkMuted">Pick what feels doable. You can change it any month.</AppText>
      </View>

      <Card flush>
        <View style={styles.row}>
          <View style={styles.flex}>
            <AppText variant="bodyStrong">From money left over</AppText>
            <AppText variant="caption" color="inkMuted">
              {need.availableCents > 0
                ? `You usually keep ${whole(need.availableCents)}`
                : 'Not much is usually left over yet'}
            </AppText>
          </View>
          <AppText variant="bodyStrong">{whole(sources.fromLeftCents)}</AppText>
        </View>
        {sources.trims.map((trim) => (
          <CheckRow
            key={trim.categoryId}
            divider
            title={`${trim.name}: ${whole(trim.cents)}`}
            subtitle={`Plan ${whole(trim.trimmedCents)} instead of ${whole(trim.planCents)}`}
            checked={on[trim.categoryId]}
            onToggle={() => setOff({ ...off, [trim.categoryId]: on[trim.categoryId] })}
          />
        ))}
        <View style={[styles.row, styles.total]}>
          <AppText variant="bodyStrong" style={styles.flex}>
            Each month
          </AppText>
          <AppText variant="h2" color="evergreen">
            {whole(monthly)}
          </AppText>
        </View>
      </Card>
      {late && ready ? (
        <AppText variant="caption" color="amberInk" accessibilityLiveRegion="polite">
          {monthsBetween(money.currentMonth, ready) > FAR_MONTHS
            ? `At ${whole(monthly)} a month it would take more than ${FAR_MONTHS / 12} years. A later month, a lower price or a bigger trim would help.`
            : `That gets you there in ${formatMonth(ready)} instead${need.level === 'tight' ? '.' : '. Still a yes.'}`}
        </AppText>
      ) : null}
      {sources.trims.length > 0 ? (
        <AppText variant="caption" color="inkMuted">
          Trims lower next month’s plan for those categories. The monthly check-in carries it
          forward, and you can change it any time.
        </AppText>
      ) : null}

      {milestones.length > 0 ? (
        <View style={styles.section}>
          <AppText variant="h2" accessibilityRole="header">
            Moments along the way
          </AppText>
          <View style={styles.moments}>
            {milestones.map((m) => {
              const done = m.share === 1;
              return (
                <View
                  key={m.share}
                  style={[styles.moment, done && styles.momentReady]}
                  accessible
                  accessibilityLabel={`${done ? 'Ready' : `${m.share * 100}%`} in ${formatMonth(m.month)}`}
                >
                  <AppText variant="bodyStrong" color={done ? 'amberInk' : 'evergreen'}>
                    {done ? 'Ready' : `${m.share * 100}%`}
                  </AppText>
                  <AppText variant="caption" color={done ? 'amberInk' : 'inkMuted'}>
                    {formatMonth(m.month, sameYear ? 'MMM' : 'MMM yyyy')}
                  </AppText>
                </View>
              );
            })}
          </View>
          <AppText variant="caption" color="inkMuted">
            Each one gets a small celebration.
          </AppText>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.xs },
  flex: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 56,
  },
  total: { borderTopWidth: 1, borderTopColor: colors.divider },
  section: { gap: space.sm },
  moments: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  moment: {
    flexGrow: 1,
    flexBasis: 70,
    alignItems: 'center',
    gap: 2,
    paddingVertical: space.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
  },
  momentReady: { backgroundColor: colors.amberWash, borderColor: colors.harvest },
});
