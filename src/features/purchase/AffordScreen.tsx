import { router, useLocalSearchParams } from 'expo-router';
import {
  CalendarCheck,
  Check,
  Hourglass,
  Info,
  KeyRound,
  Landmark,
  Smile,
  Wallet,
  Wrench,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, LoadingScreen, NavHeader, Screen } from '@/components';
// Its own import: the animation library would load in every test that uses the components.
import { GlassSwitch } from '@/components/GlassSwitch';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import {
  addMonthsToKey,
  type AffordLevel,
  checkAffordability,
  firstDoableMonth,
  formatMoney,
  formatMonth,
  monthInText,
  monthsToSave,
} from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { categoryColors, colors, radius, sizes, space } from '@/theme';

import {
  draftFromParams,
  draftToParams,
  savingBase,
  freedLine,
  purchaseKind,
  purchaseNumbers,
  purchaseQuestions,
  verdictText,
  type PurchaseParams,
} from './logic';
import { AskCoachButton } from '@/features/coach/AskCoachButton';
import { AffordGauge } from './AffordGauge';
import { usePurchaseMoney } from './usePurchaseMoney';
import { WashBackdrop } from './WashBackdrop';
import { t, useT } from '@/lib/i18n';

/** The verdict's icon and the color washed behind the top of the page. */
const LEVEL_LOOK: Record<AffordLevel, { icon: LucideIcon; wash: string }> = {
  comfortable: { icon: Smile, wash: colors.mintWash },
  doable: { icon: CalendarCheck, wash: colors.amberWash },
  tight: { icon: Hourglass, wash: colors.amberWash },
};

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
  // Saving counts from the start month picked on step 1.
  const base = savingBase(draft, money.currentMonth);
  const input = {
    saveCents: numbers.saveCents,
    usualLeftCents: money.usualLeftCents,
    committedCents: money.committedCents,
    paymentCents: numbers.paymentCents,
    runningCents: plan.runningCents,
    freedCents: plan.freedCents ?? 0,
  };
  const result = checkAffordability({
    ...input,
    months: monthsToSave(base, month),
  });
  const startMonth = addMonthsToKey(base, 1);
  const verdict = verdictText({
    level: result.level,
    share: result.share,
    monthlyCents: result.monthlyCents,
    saveCents: numbers.saveCents,
    pay: plan.pay,
    startMonth,
    betterMonth:
      result.level === 'tight' ? firstDoableMonth(input, base, addMonthsToKey(month, 1)) : null,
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
  // A home: the rent that stops after moving pays for it too, said plainly (Josue's request).
  const freedCents = plan.freedCents ?? 0;
  const freedText = freedLine({
    freedCents,
    availableAfterCents: result.availableAfterCents,
    afterCents: numbers.paymentCents + plan.runningCents,
    leftAfterCents: result.leftAfterCents,
  });

  function makeItHappen() {
    if (!draft) return;
    router.push({ pathname: '/purchase/plan', params: draftToParams({ ...draft, month }) });
  }

  const look = LEVEL_LOOK[result.level];
  const LevelIcon = look.icon;

  return (
    <Screen
      backdrop={<WashBackdrop color={look.wash} />}
      floatFooter
      floating={
        <AskCoachButton
          title={t('purchase.askCoach')}
          questions={purchaseQuestions('check', {
            name: draft.name,
            priceCents: plan.priceCents,
            month,
            pay: plan.pay,
            plan,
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

      <Rise order={0}>
        <Card tone="green" style={styles.hero}>
          <HeroGradient />
          <View style={styles.heroTop}>
            <AppText variant="caption" color="onGreenMuted" style={styles.flex}>
              {t('purchase.canWeIn', { month: monthInText(month, 'MMMM') })}
            </AppText>
            <View style={[styles.badge, tight && styles.badgeTight]}>
              <LevelIcon
                size={sizes.iconSmall}
                color={tight ? colors.amberInk : colors.ink}
                strokeWidth={sizes.iconStroke}
              />
              <AppText variant="label" color={tight ? 'amberInk' : 'ink'}>
                {verdict.badge}
              </AppText>
            </View>
          </View>
          <AppText variant="h1" color="white" accessibilityRole="header">
            {verdict.title}
          </AppText>
          <View accessible accessibilityLabel={`${t('purchase.shareLabel')}: ${shareText}`}>
            <AffordGauge share={result.share} level={result.level} />
          </View>
          <AppText color="white">{verdict.body}</AppText>
          <AppText variant="caption" color="onGreenMuted">
            {shareText}
          </AppText>
          {freedText ? (
            <View style={styles.freed}>
              <KeyRound
                size={sizes.iconSmall}
                color={colors.harvest}
                strokeWidth={sizes.iconStroke}
              />
              <AppText color="white" style={styles.flex}>
                {freedText}
              </AppText>
            </View>
          ) : null}
        </Card>
      </Rise>

      {saving ? (
        <Rise order={1}>
          <View style={styles.section}>
            <AppText variant="label" color="inkMuted">
              {t('purchase.tryMonth')}
            </AppText>
            <GlassSwitch
              options={monthChoices.map((m) => ({ value: m, label: formatMonth(m, 'MMM yyyy') }))}
              value={month}
              onChange={setMonth}
              accessibilityLabel={t('notify.month')}
            />
          </View>
        </Rise>
      ) : null}

      <Rise order={2}>
        <Card style={styles.after}>
          <AppText variant="h2" accessibilityRole="header">
            {t('purchase.after')}
          </AppText>
          {numbers.paymentCents > 0 ? (
            <Line
              icon={Landmark}
              tint={categoryColors.blue}
              label={t('purchase.loanPayment')}
              value={t('purchase.perMonth', { amount: whole(numbers.paymentCents) })}
            />
          ) : null}
          {plan.runningCents > 0 ? (
            <Line
              icon={Wrench}
              tint={categoryColors.olive}
              label={t('purchase.estimate', { what: runningLabel })}
              value={t('purchase.perMonth', { amount: whole(plan.runningCents) })}
            />
          ) : null}
          {freedCents > 0 ? (
            <Line
              icon={KeyRound}
              tint={categoryColors.green}
              label={t('purchase.rentStops')}
              value={`+${t('purchase.perMonth', { amount: whole(freedCents) })}`}
            />
          ) : null}
          {numbers.paymentCents === 0 && plan.runningCents === 0 ? (
            <AppText color="inkMuted">{t('purchase.nothingNew')}</AppText>
          ) : null}
          <View style={styles.total}>
            <View style={[styles.lineIcon, { backgroundColor: colors.mintWash }]}>
              <Wallet
                size={sizes.iconSmall}
                color={colors.evergreen}
                strokeWidth={sizes.iconStroke}
              />
            </View>
            <AppText variant="bodyStrong" style={styles.flex}>
              {t('purchase.leftUsual')}
            </AppText>
            <AppText
              variant="bodyStrong"
              color={result.leftAfterCents < 0 ? 'overInk' : 'evergreen'}
            >
              {formatMoney(result.leftAfterCents, { whole: true })}
            </AppText>
          </View>
        </Card>
      </Rise>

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

function Line({
  icon: Icon,
  tint,
  label,
  value,
}: {
  icon: LucideIcon;
  tint: { bg: string; fg: string };
  label: string;
  value: string;
}) {
  return (
    <View style={styles.line}>
      <View style={[styles.lineIcon, { backgroundColor: tint.bg }]}>
        <Icon size={sizes.iconSmall} color={tint.fg} strokeWidth={sizes.iconStroke} />
      </View>
      <AppText color="inkMuted" style={styles.flex}>
        {label}
      </AppText>
      <AppText variant="bodyStrong">{value}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { gap: space.md },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    backgroundColor: colors.harvest,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  badgeTight: { backgroundColor: colors.amberWash },
  section: { gap: space.sm },
  after: { gap: space.md },
  lineIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
  freed: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
    borderTopWidth: 1,
    borderTopColor: colors.onGreenGlassEdge,
    paddingTop: space.md,
  },
});
