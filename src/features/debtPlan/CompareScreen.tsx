import { router, useIsFocused } from 'expo-router';
import { ChevronRight, Info, ListChecks, TrendingDown } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  EmptyState,
  LoadingScreen,
  MissingBox,
  Money,
  MoneyInput,
  NavHeader,
  OptionField,
  Screen,
  StepTitle,
} from '@/components';
import { reportWriteError, saveDebtPlan } from '@/lib/firebase';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import { formatMoney, formatMonth, monthInText } from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { AskCoachButton } from '@/features/coach/AskCoachButton';
import { CountUpMoney } from '@/features/home/CountUpMoney';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import type { Cents, DebtStrategy } from '@/types';

import {
  compareNote,
  debtSegments,
  EXTRA_CHOICES,
  extraHeadline,
  planTags,
  type PlanTag,
  runStrategy,
  strategies,
  strategyInfo,
  type StrategyResult,
  payoffQuestions,
} from './logic';
import { DebtSegments } from './DebtSegments';
import { PLAN_ICONS } from './planIcons';
import { useDebtPlanData } from './useDebtPlanData';
import { t, useT } from '@/lib/i18n';

/**
 * Debt payoff plan, "Pick your payoff plan" (B1): snowball and avalanche side by side, with
 * the extra paid each month on top of what they pay now. "Use …" opens the preview. Nothing is
 * picked for them (Josue's rule): the extra amount and the plan both start empty, and "Use …"
 * outlines what's missing in red.
 */
export function CompareScreen() {
  useT();
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const data = useDebtPlanData(hid);
  const large = useLargeText();
  // extraCents null: "Another amount" picked, nothing typed yet.
  const [picked, setPicked] = useState<{ strategy?: DebtStrategy; extraCents?: Cents | null }>({});
  // True once "Another amount" is picked: a box to type their own amount shows under the list.
  const [other, setOther] = useState(false);
  // Shown once "Use …" is tapped before an amount is picked (the button isn't greyed out for it).
  const [missingExtra, setMissingExtra] = useState(false);
  // Shown once "Use …" is tapped before Snowball or Avalanche is picked.
  const [missingPlan, setMissingPlan] = useState(false);

  // Not picked for them either, even with a plan saved (Josue's rule).
  const strategy: DebtStrategy | null = picked.strategy ?? null;
  // Nothing is picked for them (Josue's rule): empty until they choose, even with a plan saved
  // (the saved plan shows in its own card at the bottom).
  const extraCents: Cents | null = picked.extraCents !== undefined ? picked.extraCents : null;
  // Only while this page is on screen: with the plan's preview on top, saving there goes Home
  // and must not be stopped by this page's question.
  const focused = useIsFocused();
  const dirty =
    focused &&
    data !== undefined &&
    data.debts.length > 0 &&
    strategy !== null &&
    extraCents !== null &&
    (strategy !== data.plan?.strategy || extraCents !== data.plan?.extraCents);

  function save(): boolean {
    if (!data || extraCents === null || strategy === null) return false;
    saveDebtPlan(hid, {
      strategy,
      extraCents,
      startedOn: data.plan?.startedOn ?? data.today,
    }).catch(reportWriteError('saveDebtPlan'));
    return true;
  }
  useUnsavedChanges(dirty, save, {
    title: t('debtPlan.saveTitle'),
    message: t('debtPlan.saveBody'),
  });

  if (!session) return null;
  if (!data) return <LoadingScreen tone="linen" />;

  if (data.debts.length === 0) {
    return (
      <Screen>
        <NavHeader left={{ label: t('common.back'), onPress: () => goBack('/') }} />
        <EmptyState
          icon={<TrendingDown size={28} color={colors.evergreen} strokeWidth={sizes.iconStroke} />}
          title={t('debtPlan.noDebts')}
          body={t('debtPlan.noDebtsBody')}
          actionLabel={t('debtPlan.addDebt')}
          onAction={() => router.push({ pathname: '/bills/new', params: { kind: 'debt' } })}
        />
      </Screen>
    );
  }

  // The rollover (payments of debts already paid off) keeps going to debts, like extra money.
  const run = (s: DebtStrategy, extra: Cents) =>
    runStrategy(data.debts, s, extra + data.rolloverCents, data.currentMonth);
  // Until an amount is picked, the cards show what they pay now (no extra).
  const shownExtra = extraCents ?? 0;
  const results: Record<DebtStrategy, StrategyResult | null> = {
    snowball: run('snowball', shownExtra),
    avalanche: run('avalanche', shownExtra),
  };
  const chosen = strategy === null ? null : results[strategy];
  const headline =
    extraCents === null || strategy === null
      ? null
      : extraHeadline(extraCents, chosen, run(strategy, 0));
  const tags = planTags(results.snowball, results.avalanche);
  const note = compareNote(results.snowball, results.avalanche);
  const totalCents = data.debts.reduce((sum, d) => sum + d.balanceCents, 0);
  const count = data.debts.length;
  // A saved amount that isn't one of the usual choices shows as its own option.
  const savedExtra = data.plan?.extraCents;
  const choices =
    savedExtra === undefined || EXTRA_CHOICES.includes(savedExtra)
      ? EXTRA_CHOICES
      : [...EXTRA_CHOICES, savedExtra].sort((a, b) => a - b);
  const name = strategy === null ? null : strategyInfo(strategy).name;
  const segments = debtSegments(
    data.accounts,
    data.entries,
    data.debts.map((d) => d.account.id),
  );

  // Only a preview: the plan is saved on the next page, with "Save this plan".
  function use() {
    // Both are checked at once, so every missing part shows its red outline.
    const noExtra = extraCents === null;
    const noPlan = strategy === null;
    if (noExtra) setMissingExtra(true);
    if (noPlan) setMissingPlan(true);
    if (noExtra || noPlan) return;
    router.push({ pathname: '/debt-plan', params: { strategy, extra: String(extraCents) } });
  }
  const savedResult = data.plan ? run(data.plan.strategy, data.plan.extraCents) : null;

  return (
    <Screen
      floatFooter
      floating={
        <AskCoachButton
          title={t('debtPlan.askCoach')}
          questions={payoffQuestions({ kind: 'compare', extraCents })}
        />
      }
      backdrop={<WashBackdrop color={colors.mintWash} />}
      footer={
        <Button
          label={name ? t('debtPlan.use', { name }) : t('debtPlan.useThis')}
          // Never greyed out for a missing pick; only a plan that can't finish stays off.
          disabled={strategy !== null && extraCents !== null && !chosen}
          onPress={use}
        />
      }
    >
      <NavHeader
        title={t('debtPlan.title', {
          debts: t('debtPlan.debts', { count }),
          amount: formatMoney(totalCents, { whole: true }),
        })}
        left={{ label: t('common.back'), onPress: () => goBack('/') }}
      />
      <AppText variant="h1" accessibilityRole="header">
        {t('debtPlan.pick')}
      </AppText>

      <Rise order={0}>
        <Card tone="green" style={styles.hero}>
          <HeroGradient />
          <AppText variant="caption" color="onGreenMuted">
            {t('debtPlan.youOwe')}
          </AppText>
          <CountUpMoney cents={totalCents} whole variant="display" color="white" />
          <AppText color="white">
            {t('debtPlan.heroLine', {
              debts: t('debtPlan.debts', { count }),
              amount: formatMoney(data.payingCents, { whole: true }),
            })}
          </AppText>
          <DebtSegments segments={segments} onGreen label={t('debtPlan.debts', { count })} />
        </Card>
      </Rise>

      <Rise order={1}>
        <View style={styles.section}>
          <StepTitle n={1} title={t('debtPlan.stepExtra')} />
          <OptionField
            label={t('debtPlan.extraLabel', {
              amount: formatMoney(data.payingCents, { whole: true }),
            })}
            placeholder={t('debtPlan.pickAmount')}
            value={other ? OTHER : extraCents === null ? null : String(extraCents)}
            options={[
              ...choices.map((cents) => ({
                value: String(cents),
                label:
                  cents === 0
                    ? t('debtPlan.noExtra')
                    : t('debtPlan.aMonth', { amount: formatMoney(cents, { whole: true }) }),
              })),
              { value: OTHER, label: t('debtPlan.another') },
            ]}
            error={missingExtra && !other}
            onChange={(value) => {
              setMissingExtra(false);
              if (value === OTHER) {
                setOther(true);
                setPicked((p) => ({ ...p, extraCents: null }));
              } else {
                setOther(false);
                setPicked((p) => ({ ...p, extraCents: Number(value) }));
              }
            }}
          />
          {other ? (
            <View style={styles.other}>
              <AppText variant="label">{t('debtPlan.yourExtra')}</AppText>
              <MoneyInput
                size="field"
                cents={extraCents}
                placeholder={15000}
                accessibilityLabel={t('debtPlan.yourExtra')}
                error={missingExtra}
                onChange={(cents) => {
                  setPicked((p) => ({ ...p, extraCents: cents }));
                  setMissingExtra(false);
                }}
              />
            </View>
          ) : null}
          {missingExtra ? (
            <AppText color="overInk" accessibilityLiveRegion="polite">
              {other ? t('debtPlan.typeExtra') : t('debtPlan.pickExtra')}
            </AppText>
          ) : null}
          {extraCents === null ? (
            <AppText variant="caption" color="inkMuted">
              {t('debtPlan.showingNow')}
            </AppText>
          ) : null}
        </View>
      </Rise>

      <Rise order={2}>
        <View style={styles.section}>
          <StepTitle n={2} title={t('debtPlan.stepPlan')} />
          <MissingBox missing={missingPlan}>
            <View style={large ? styles.cardsStacked : styles.cards} accessibilityRole="radiogroup">
              {strategies().map((s) => (
                <PlanCard
                  key={s.id}
                  id={s.id}
                  name={s.name}
                  rule={s.rule}
                  why={s.why}
                  result={results[s.id]}
                  tags={tags[s.id]}
                  selected={s.id === strategy}
                  onPress={() => {
                    setMissingPlan(false);
                    setPicked((p) => ({ ...p, strategy: s.id }));
                  }}
                />
              ))}
            </View>
          </MissingBox>
          {missingPlan ? (
            <AppText color="overInk" accessibilityLiveRegion="polite">
              {t('debtPlan.pickPlan')}
            </AppText>
          ) : null}
          {headline ? (
            <AppText variant="label" color={chosen ? 'evergreen' : 'amberInk'}>
              {headline}
            </AppText>
          ) : null}
        </View>
      </Rise>

      {note ? (
        <Rise order={3}>
          <Card tone="mint" style={styles.note}>
            <View style={styles.noteIcon}>
              <Info
                size={sizes.iconSmall}
                color={colors.evergreen}
                strokeWidth={sizes.iconStroke}
              />
            </View>
            <AppText variant="caption" style={styles.flex}>
              {note}
            </AppText>
          </Card>
        </Rise>
      ) : null}

      {data.plan ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            savedResult
              ? t('debtPlan.yourPlanLabelFree', {
                  name: strategyInfo(data.plan.strategy).name,
                  month: monthInText(savedResult.debtFreeMonth, 'MMMM yyyy'),
                })
              : t('debtPlan.yourPlanLabel', { name: strategyInfo(data.plan.strategy).name })
          }
          accessibilityHint={t('debtPlan.opensSaved')}
          onPress={() => router.push('/debt-plan')}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Card style={styles.saved}>
            <View style={styles.savedIcon}>
              <ListChecks
                size={sizes.icon}
                color={colors.evergreen}
                strokeWidth={sizes.iconStroke}
              />
            </View>
            <View style={styles.flex}>
              <AppText variant="label" color="inkMuted">
                {t('debtPlan.yourPlan')}
              </AppText>
              <AppText variant="bodyStrong">
                {strategyInfo(data.plan.strategy).name}
                {data.plan.extraCents > 0
                  ? t('debtPlan.plusMonth', {
                      amount: formatMoney(data.plan.extraCents, { whole: true }),
                    })
                  : ''}
              </AppText>
              {savedResult ? (
                <AppText variant="caption" color="inkMuted">
                  {t('debtPlan.freeNextWin', {
                    month: monthInText(savedResult.debtFreeMonth, 'MMM yyyy'),
                    name: savedResult.order[0].account.name,
                  })}
                </AppText>
              ) : null}
            </View>
            <ChevronRight
              size={sizes.icon}
              color={colors.inkMuted}
              strokeWidth={sizes.iconStroke}
            />
          </Card>
        </Pressable>
      ) : null}
    </Screen>
  );
}

function PlanCard({
  id,
  name,
  rule,
  why,
  result,
  tags,
  selected,
  onPress,
}: {
  id: DebtStrategy;
  name: string;
  rule: string;
  why: string;
  result: StrategyResult | null;
  tags: PlanTag[];
  selected: boolean;
  onPress: () => void;
}) {
  const Icon = PLAN_ICONS[id];
  const month = (m: string) => formatMonth(m, 'MMM yyyy');
  const label = result
    ? t('debtPlan.cardLabel', {
        name,
        rule,
        free: month(result.debtFreeMonth),
        interest: formatMoney(result.interestCents, { whole: true }),
        first: month(result.firstWinMonth),
      })
    : t('debtPlan.cardLabelStuck', { name, rule });
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={[label, ...tags.map(tagText)].join('. ')}
      onPress={onPress}
      style={[styles.plan, selected && styles.planSelected]}
    >
      <View style={styles.planTop}>
        <View style={[styles.planIcon, selected && styles.planIconOn]}>
          <Icon
            size={sizes.icon}
            color={selected ? colors.white : colors.evergreen}
            strokeWidth={sizes.iconStroke}
          />
        </View>
        <View style={styles.flex} />
        <View style={[styles.radio, selected && styles.radioOn]}>
          {selected ? <View style={styles.radioDot} /> : null}
        </View>
      </View>
      <AppText variant="bodyStrong">{name}</AppText>
      <AppText variant="caption" color="inkMuted">
        {rule}
      </AppText>
      {tags.length > 0 ? (
        <View style={styles.tags}>
          {tags.map((tag) => (
            <View key={tag} style={styles.tag}>
              <AppText variant="label" color="amberInk">
                {tagText(tag)}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}
      {result ? (
        <>
          <Stat label={t('debtPlan.debtFree')} value={month(result.debtFreeMonth)} />
          <View style={styles.stat}>
            <AppText variant="caption" color="inkMuted">
              {t('debtPlan.interestPaid')}
            </AppText>
            <Money cents={result.interestCents} whole />
          </View>
          <Stat label={t('debtPlan.firstGone')} value={month(result.firstWinMonth)} />
          <AppText variant="caption" color="inkMuted">
            {why}
          </AppText>
        </>
      ) : (
        <AppText variant="caption" color="amberInk">
          {t('debtPlan.notWithThese')}
        </AppText>
      )}
    </Pressable>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <AppText variant="caption" color="inkMuted">
        {label}
      </AppText>
      <AppText variant="money">{value}</AppText>
    </View>
  );
}

function tagText(tag: PlanTag): string {
  return t(`debtPlan.tag.${tag}`);
}

/** The "Another amount" option: a box to type their own extra amount appears. */
const OTHER = 'other';

const styles = StyleSheet.create({
  other: { gap: space.xs },
  flex: { flex: 1 },
  section: { gap: space.sm },
  hero: { gap: space.xs },
  planIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.mintWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planIconOn: { backgroundColor: colors.evergreen },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginTop: space.xs },
  tag: {
    backgroundColor: colors.amberWash,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
  },
  noteIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savedIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.mintWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cards: { flexDirection: 'row', gap: space.sm },
  cardsStacked: { gap: space.sm },
  plan: {
    flex: 1,
    gap: space.xs,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  planSelected: {
    borderWidth: 2,
    borderColor: colors.evergreen,
    padding: space.md - 1,
    backgroundColor: colors.mintWash,
  },
  planTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: colors.evergreen, backgroundColor: colors.evergreen },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.card },
  stat: { gap: 2, marginTop: space.xs },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  saved: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  pressed: { opacity: 0.8 },
});
