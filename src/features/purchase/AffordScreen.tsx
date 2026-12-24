import { router, useLocalSearchParams } from 'expo-router';
import { Check, Info } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  Chip,
  LoadingScreen,
  NavHeader,
  ProgressBar,
  Screen,
} from '@/components';
import {
  addMonthsToKey,
  checkAffordability,
  firstDoableMonth,
  formatMoney,
  formatMonth,
  monthInText,
  monthsToSave,
} from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';

import {
  draftFromParams,
  draftToParams,
  purchaseKind,
  purchaseNumbers,
  purchaseQuestions,
  verdictText,
  type PurchaseParams,
} from './logic';
import { AskCoachButton } from '@/features/coach/AskCoachButton';
import { usePurchaseMoney } from './usePurchaseMoney';
import { t, useT } from '@/lib/i18n';

/** "Try another month": the chosen month, and 3 and 6 months later. */
const OTHER_MONTHS = [0, 3, 6];

/**
 * Big purchase planner, "Can we afford it?" (A2): a plain verdict from the family's own months,
 * with other savings goals counted first. Tight is amber, never red, and never a flat no.
 */
export function AffordScreen() {
  useT();
  const params = useLocalSearchParams<PurchaseParams>();
  const session = useHousehold();
  const money = usePurchaseMoney(session?.household.id ?? '');
  const draft = draftFromParams(params);
  const [month, setMonth] = useState(draft?.month ?? '');

  if (!session) return null;
  if (!draft) {
    return (
      <Screen>
        <NavHeader left={{ label: t('common.back'), onPress: () => goBack('/') }} />
        <AppText>{t('purchase.missing')}</AppText>
      </Screen>
    );
  }
  if (!money) return <LoadingScreen tone="linen" />;

  const { plan } = draft;
  const numbers = purchaseNumbers(plan);
  const input = {
    saveCents: numbers.saveCents,
    usualLeftCents: money.usualLeftCents,
    committedCents: money.committedCents,
    paymentCents: numbers.paymentCents,
    runningCents: plan.runningCents,
  };
  const result = checkAffordability({
    ...input,
    months: monthsToSave(money.currentMonth, month),
  });
  const startMonth = addMonthsToKey(money.currentMonth, 1);
  const verdict = verdictText({
    level: result.level,
    share: result.share,
    monthlyCents: result.monthlyCents,
    saveCents: numbers.saveCents,
    pay: plan.pay,
    startMonth,
    betterMonth:
      result.level === 'tight'
        ? firstDoableMonth(input, money.currentMonth, addMonthsToKey(month, 1))
        : null,
  });
  const tight = result.level === 'tight';
  const whole = (c: number) => formatMoney(c, { whole: true });
  const usual = whole(Math.max(0, result.availableCents));
  const shareText =
    result.availableCents <= 0
      ? t('purchase.noLeftOver')
      : result.share > 1
        ? t('purchase.moreThanUsual', { amount: usual })
        : t('purchase.shareOfUsual', { percent: Math.round(result.share * 100), amount: usual });
  const runningLabel = purchaseKind(plan.kind).runningLabel ?? t('purchase.otherRunning');
  const monthChoices = OTHER_MONTHS.map((n) => addMonthsToKey(draft.month, n));
  const saving = numbers.saveCents > 0;

  function makeItHappen() {
    if (!draft) return;
    router.push({ pathname: '/purchase/plan', params: draftToParams({ ...draft, month }) });
  }

  return (
    <Screen
      floatFooter
      floating={
        <AskCoachButton
          title={t('purchase.askCoach')}
          questions={purchaseQuestions('check', {
            name: draft.name,
            priceCents: plan.priceCents,
            month,
            pay: plan.pay,
          })}
        />
      }
      footer={
        saving ? (
          <Button label={t('purchase.makeItHappen')} onPress={makeItHappen} />
        ) : (
          <Button label={t('purchase.done')} onPress={() => router.dismissTo('/')} />
        )
      }
    >
      <NavHeader
        title={t('purchase.title', { name: draft.name, amount: whole(plan.priceCents) })}
        left={{ label: t('common.back'), onPress: () => goBack('/') }}
      />

      <Card tone="green" style={styles.hero}>
        <View style={styles.heroTop}>
          <AppText variant="caption" color="onGreenMuted" style={styles.flex}>
            {t('purchase.canWeIn', { month: monthInText(month, 'MMMM') })}
          </AppText>
          <View style={[styles.badge, tight && styles.badgeTight]}>
            <AppText variant="label" color={tight ? 'amberInk' : 'ink'}>
              {verdict.badge}
            </AppText>
          </View>
        </View>
        <AppText variant="h1" color="white" accessibilityRole="header">
          {verdict.title}
        </AppText>
        <AppText color="white">{verdict.body}</AppText>
        <ProgressBar
          value={Math.min(1, result.share)}
          tone="harvest"
          onGreen
          accessibilityLabel={t('purchase.shareLabel')}
        />
        <AppText variant="caption" color="onGreenMuted">
          {shareText}
        </AppText>
      </Card>

      {saving ? (
        <View style={styles.section}>
          <AppText variant="label" color="inkMuted">
            {t('purchase.tryMonth')}
          </AppText>
          <View
            style={styles.chips}
            accessibilityRole="radiogroup"
            accessibilityLabel={t('notify.month')}
          >
            {monthChoices.map((m) => (
              <Chip
                key={m}
                label={formatMonth(m, 'MMM yyyy')}
                selected={m === month}
                onPress={() => setMonth(m)}
              />
            ))}
          </View>
        </View>
      ) : null}

      <Card style={styles.after}>
        <AppText variant="h2" accessibilityRole="header">
          {t('purchase.after')}
        </AppText>
        {numbers.paymentCents > 0 ? (
          <Line
            label={t('purchase.loanPayment')}
            value={t('purchase.perMonth', { amount: whole(numbers.paymentCents) })}
          />
        ) : null}
        {plan.runningCents > 0 ? (
          <Line
            label={t('purchase.estimate', { what: runningLabel })}
            value={t('purchase.perMonth', { amount: whole(plan.runningCents) })}
          />
        ) : null}
        {numbers.paymentCents === 0 && plan.runningCents === 0 ? (
          <AppText color="inkMuted">{t('purchase.nothingNew')}</AppText>
        ) : null}
        <View style={styles.total}>
          <AppText variant="bodyStrong" style={styles.flex}>
            {t('purchase.leftUsual')}
          </AppText>
          <AppText variant="bodyStrong" color={result.leftAfterCents < 0 ? 'overInk' : 'evergreen'}>
            {formatMoney(result.leftAfterCents, { whole: true })}
          </AppText>
        </View>
      </Card>

      {money.committedCents > 0 ? (
        <Card tone="mint" style={styles.note}>
          <Check size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
          <AppText variant="caption" style={styles.flex}>
            {t('purchase.goalsFirst', { amount: whole(money.committedCents) })}
          </AppText>
        </Card>
      ) : null}
      {money.basedOn === 'plan' ? (
        <Card tone="mint" style={styles.note}>
          <Info size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
          <AppText variant="caption" style={styles.flex}>
            {t('purchase.usesPlan')}
          </AppText>
        </Card>
      ) : (
        <AppText variant="caption" color="inkMuted">
          {t('purchase.basedOn', { count: money.months })}
        </AppText>
      )}
      {!saving ? (
        <AppText variant="caption" color="inkMuted">
          {t('purchase.addLoan')}
        </AppText>
      ) : null}
    </Screen>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.line}>
      <AppText color="inkMuted" style={styles.flex}>
        {label}
      </AppText>
      <AppText variant="bodyStrong">{value}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { gap: space.sm },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  badge: {
    backgroundColor: colors.harvest,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  badgeTight: { backgroundColor: colors.amberWash },
  section: { gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  after: { gap: space.sm },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  total: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: space.sm,
  },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
