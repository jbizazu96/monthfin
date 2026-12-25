import { router, useLocalSearchParams } from 'expo-router';
import { Flag } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, CheckRow, LoadingScreen, NavHeader, Screen } from '@/components';
import { CountUpMoney } from '@/features/home/CountUpMoney';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { reportWriteError, startPurchaseFund } from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import {
  addMonthsToKey,
  checkAffordability,
  formatMoney,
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
import { colors, radius, sizes, space } from '@/theme';

import {
  draftFromParams,
  savingBase,
  monthlyFromSources,
  purchaseNumbers,
  purchaseSources,
  suggestTrims,
  trimmedPlan,
  type PurchaseParams,
  purchaseQuestions,
} from './logic';
import { Milestones } from './Milestones';
import { usePurchaseMoney } from './usePurchaseMoney';
import { WashBackdrop } from './WashBackdrop';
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
          months: monthsToSave(savingBase(draft, money.currentMonth), draft.month),
          usualLeftCents: money.usualLeftCents,
          committedCents: money.committedCents,
          paymentCents: numbers.paymentCents,
          runningCents: draft.plan.runningCents,
          freedCents: draft.plan.freedCents ?? 0,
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
    draft && money && numbers
      ? readyMonth(numbers.saveCents, monthly, savingBase(draft, money.currentMonth))
      : null;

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
        ...(draft.start ? { startMonth: draft.start } : {}),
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
  const milestones = savingMilestones(
    numbers.saveCents,
    monthly,
    savingBase(draft, money.currentMonth),
  );
  // Month names alone are enough within a year; further out they need the year.
  const sameYear = milestones.every((m) => monthsBetween(money.currentMonth, m.month) <= 12);

  // The bar over the sources: money left over, then the trims that are on.
  const trimsOn = monthly - sources.fromLeftCents;
  const fundMonth = ready && ready > draft.month ? ready : draft.month;

  return (
    <Screen
      backdrop={<WashBackdrop color={colors.mintWash} />}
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
              plan: draft.plan,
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
      <Rise order={0}>
        <Card tone="green" style={styles.hero}>
          <HeroGradient />
          <AppText variant="caption" color="onGreenMuted">
            {t('purchase.yourFund', { name: draft.name })}
          </AppText>
          <View style={styles.heroAmount}>
            <CountUpMoney cents={monthly} whole variant="display" color="white" />
            <AppText color="onGreenMuted">{t('purchase.aMonth')}</AppText>
          </View>
          {monthly > 0 ? (
            <View style={styles.heroReady}>
              <Flag size={sizes.iconSmall} color={colors.harvest} strokeWidth={sizes.iconStroke} />
              <AppText variant="bodyStrong" color="white">
                {t('purchase.readyBy', { month: monthInText(fundMonth, 'MMMM yyyy') })}
              </AppText>
            </View>
          ) : null}
        </Card>
      </Rise>

      <Rise order={1}>
        <View style={styles.intro}>
          <AppText variant="h2" accessibilityRole="header">
            {t('purchase.whereFrom', { amount: whole(monthly) })}
          </AppText>
          <AppText color="inkMuted">{t('purchase.doablePick')}</AppText>
        </View>
      </Rise>

      <Rise order={2}>
        <Card flush>
          {monthly > 0 ? (
            <View style={styles.barWrap} importantForAccessibility="no-hide-descendants">
              <View style={styles.bar}>
                <View style={[styles.barLeft, { flex: sources.fromLeftCents }]} />
                {trimsOn > 0 ? <View style={[styles.barTrims, { flex: trimsOn }]} /> : null}
              </View>
              {sources.trims.length > 0 ? (
                <View style={styles.legend}>
                  <View style={styles.legendItem}>
                    <View style={[styles.legendDot, styles.barLeft]} />
                    <AppText variant="caption" color="inkMuted">
                      {t('purchase.legendLeft')}
                    </AppText>
                  </View>
                  <View style={styles.legendItem}>
                    <View style={[styles.legendDot, styles.barTrims]} />
                    <AppText variant="caption" color="inkMuted">
                      {t('purchase.legendTrims')}
                    </AppText>
                  </View>
                </View>
              ) : null}
            </View>
          ) : null}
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
      </Rise>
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
        <Rise order={3}>
          <View style={styles.section}>
            <AppText variant="h2" accessibilityRole="header">
              {t('purchase.moments')}
            </AppText>
            <Card>
              <Milestones milestones={milestones} withYear={!sameYear} />
            </Card>
            <AppText variant="caption" color="inkMuted">
              {t('purchase.celebration')}
            </AppText>
          </View>
        </Rise>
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
  hero: { gap: space.sm },
  heroAmount: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm, flexWrap: 'wrap' },
  heroReady: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  barWrap: { gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.lg },
  bar: {
    flexDirection: 'row',
    height: 10,
    borderRadius: radius.pill,
    overflow: 'hidden',
    backgroundColor: colors.track,
    gap: 2,
  },
  barLeft: { backgroundColor: colors.evergreen },
  barTrims: { backgroundColor: colors.harvest },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
});
