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
  monthInText,
  monthsBetween,
  monthsToSave,
  readyMonth,
  savingMilestones,
} from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { AskCoachButton } from '@/features/coach/AskCoachButton';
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
  purchaseQuestions,
} from './logic';
import { usePurchaseMoney } from './usePurchaseMoney';
import { t, useT } from '@/lib/i18n';

/** Further out than this, the ready month is not worth naming. */
const FAR_MONTHS = 60;

/**
 * Big purchase planner, step 2 of 2 (A3): where the monthly amount comes from (money left
 * over, plus small optional trims to categories that usually use all their plan), the
 * milestones along the way, and "Start the fund", which makes it a savings goal on Home.
 */
export function FundScreen() {
  useT();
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
    title: t('purchase.startTitle'),
    message: t('purchase.startBody'),
  });

  function start() {
    if (!write()) return;
    allowLeaving();
    showToast(t('purchase.started', { name: draft?.name ?? '' }), t('purchase.startedBody'));
    router.dismissTo('/');
  }

  if (!session) return null;
  if (!draft || !numbers) {
    return (
      <Screen>
        <NavHeader left={{ label: t('common.back'), onPress: () => goBack('/') }} />
        <AppText>{t('purchase.missing')}</AppText>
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
      floatFooter
      floating={
        draft ? (
          <AskCoachButton
            title={t('purchase.askCoach')}
            questions={purchaseQuestions('plan', {
              name: draft.name,
              priceCents: draft.plan.priceCents,
              month: draft.month,
              pay: draft.plan.pay,
              monthlyCents: monthly,
            })}
          />
        ) : null
      }
      footer={
        <>
          {monthly <= 0 ? (
            <AppText
              color="amberInk"
              align="center"
              accessibilityLiveRegion="polite"
              style={styles.footerNote}
            >
              {t('purchase.nothingYet')}
            </AppText>
          ) : null}
          <Button label={t('purchase.start')} onPress={start} disabled={monthly <= 0} />
        </>
      }
    >
      <NavHeader
        title={t('purchase.stepTwo')}
        left={{ label: t('common.back'), onPress: () => goBack('/') }}
      />
      <View style={styles.intro}>
        <AppText variant="h1" accessibilityRole="header">
          {t('purchase.whereFrom', { amount: whole(monthly) })}
        </AppText>
        <AppText color="inkMuted">{t('purchase.doablePick')}</AppText>
      </View>

      <Card flush>
        <View style={styles.row}>
          <View style={styles.flex}>
            <AppText variant="bodyStrong">{t('purchase.fromLeft')}</AppText>
            <AppText variant="caption" color="inkMuted">
              {need.availableCents > 0
                ? t('purchase.youKeep', { amount: whole(need.availableCents) })
                : t('purchase.notMuch')}
            </AppText>
          </View>
          <AppText variant="bodyStrong">{whole(sources.fromLeftCents)}</AppText>
        </View>
        {sources.trims.map((trim) => (
          <CheckRow
            key={trim.categoryId}
            divider
            title={t('purchase.trimTitle', { name: trim.name, amount: whole(trim.cents) })}
            subtitle={t('purchase.trimSub', {
              to: whole(trim.trimmedCents),
              from: whole(trim.planCents),
            })}
            checked={on[trim.categoryId]}
            onToggle={() => setOff({ ...off, [trim.categoryId]: on[trim.categoryId] })}
          />
        ))}
        <View style={[styles.row, styles.total]}>
          <AppText variant="bodyStrong" style={styles.flex}>
            {t('purchase.eachMonth')}
          </AppText>
          <AppText variant="h2" color="evergreen">
            {whole(monthly)}
          </AppText>
        </View>
      </Card>
      {late && ready ? (
        <AppText variant="caption" color="amberInk" accessibilityLiveRegion="polite">
          {monthsBetween(money.currentMonth, ready) > FAR_MONTHS
            ? t('purchase.tooFar', { amount: whole(monthly), years: FAR_MONTHS / 12 })
            : t(need.level === 'tight' ? 'purchase.instead' : 'purchase.insteadYes', {
                month: monthInText(ready, 'MMMM yyyy'),
              })}
        </AppText>
      ) : null}
      {sources.trims.length > 0 ? (
        <AppText variant="caption" color="inkMuted">
          {t('purchase.trimNote')}
        </AppText>
      ) : null}

      {milestones.length > 0 ? (
        <View style={styles.section}>
          <AppText variant="h2" accessibilityRole="header">
            {t('purchase.moments')}
          </AppText>
          <View style={styles.moments}>
            {milestones.map((m) => {
              const done = m.share === 1;
              return (
                <View
                  key={m.share}
                  style={[styles.moment, done && styles.momentReady]}
                  accessible
                  accessibilityLabel={t('purchase.momentLabel', {
                    what: done
                      ? t('purchase.ready')
                      : t('purchase.percent', { percent: m.share * 100 }),
                    month: monthInText(m.month, 'MMMM yyyy'),
                  })}
                >
                  <AppText variant="bodyStrong" color={done ? 'amberInk' : 'evergreen'}>
                    {done ? t('purchase.ready') : t('purchase.percent', { percent: m.share * 100 })}
                  </AppText>
                  <AppText variant="caption" color={done ? 'amberInk' : 'inkMuted'}>
                    {formatMonth(m.month, sameYear ? 'MMM' : 'MMM yyyy')}
                  </AppText>
                </View>
              );
            })}
          </View>
          <AppText variant="caption" color="inkMuted">
            {t('purchase.celebration')}
          </AppText>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  // A message by the floating button: on its own white card, so the page under it doesn't show through.
  footerNote: {
    alignSelf: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    overflow: 'hidden',
  },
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
