import { router, useIsFocused } from 'expo-router';
import { ChevronRight, Info, TrendingDown } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  EmptyState,
  LoadingScreen,
  Money,
  MoneyInput,
  NavHeader,
  OptionField,
  Screen,
} from '@/components';
import { reportWriteError, saveDebtPlan } from '@/lib/firebase';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import { formatMoney, formatMonth, monthInText } from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { AskCoachButton } from '@/features/coach/AskCoachButton';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import type { Cents, DebtStrategy } from '@/types';

import {
  compareNote,
  EXTRA_CHOICES,
  extraHeadline,
  runStrategy,
  strategies,
  strategyInfo,
  type StrategyResult,
  payoffQuestions,
} from './logic';
import { useDebtPlanData } from './useDebtPlanData';
import { t, useT } from '@/lib/i18n';

/**
 * Debt payoff plan, "Pick your payoff plan" (B1): snowball and avalanche side by side, with
 * the extra paid each month on top of what they pay now. "Use …" saves the plan.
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

  const strategy = picked.strategy ?? data?.plan?.strategy ?? 'snowball';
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
    (picked.strategy !== undefined || picked.extraCents !== undefined) &&
    extraCents !== null &&
    (strategy !== data.plan?.strategy || extraCents !== data.plan?.extraCents);

  function save(): boolean {
    if (!data || extraCents === null) return false;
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
  const chosen = results[strategy];
  const headline = extraCents === null ? null : extraHeadline(extraCents, chosen, run(strategy, 0));
  const note = compareNote(results.snowball, results.avalanche);
  const totalCents = data.debts.reduce((sum, d) => sum + d.balanceCents, 0);
  const count = data.debts.length;
  // A saved amount that isn't one of the usual choices shows as its own option.
  const savedExtra = data.plan?.extraCents;
  const choices =
    savedExtra === undefined || EXTRA_CHOICES.includes(savedExtra)
      ? EXTRA_CHOICES
      : [...EXTRA_CHOICES, savedExtra].sort((a, b) => a - b);
  const name = strategyInfo(strategy).name;

  // Only a preview: the plan is saved on the next page, with "Save this plan".
  function use() {
    if (extraCents === null) {
      setMissingExtra(true);
      return;
    }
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
      footer={<Button label={t('debtPlan.use', { name })} disabled={!chosen} onPress={use} />}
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

      <View style={styles.section}>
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
        {headline ? (
          <AppText variant="label" color={chosen ? 'evergreen' : 'amberInk'}>
            {headline}
          </AppText>
        ) : (
          <AppText variant="caption" color="inkMuted">
            {t('debtPlan.showingNow')}
          </AppText>
        )}
      </View>

      <View style={large ? styles.cardsStacked : styles.cards} accessibilityRole="radiogroup">
        {strategies().map((s) => (
          <PlanCard
            key={s.id}
            name={s.name}
            rule={s.rule}
            why={s.why}
            result={results[s.id]}
            selected={s.id === strategy}
            onPress={() => setPicked((p) => ({ ...p, strategy: s.id }))}
          />
        ))}
      </View>

      {note ? (
        <Card tone="mint" style={styles.note}>
          <Info size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
          <AppText variant="caption" style={styles.flex}>
            {note}
          </AppText>
        </Card>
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
  name,
  rule,
  why,
  result,
  selected,
  onPress,
}: {
  name: string;
  rule: string;
  why: string;
  result: StrategyResult | null;
  selected: boolean;
  onPress: () => void;
}) {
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
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.plan, selected && styles.planSelected]}
    >
      <View style={styles.planTop}>
        <AppText variant="bodyStrong" style={styles.flex}>
          {name}
        </AppText>
        <View style={[styles.radio, selected && styles.radioOn]}>
          {selected ? <View style={styles.radioDot} /> : null}
        </View>
      </View>
      <AppText variant="caption" color="inkMuted">
        {rule}
      </AppText>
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

/** The "Another amount" option: a box to type their own extra amount appears. */
const OTHER = 'other';

const styles = StyleSheet.create({
  other: { gap: space.xs },
  flex: { flex: 1 },
  section: { gap: space.sm },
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
  planSelected: { borderWidth: 2, borderColor: colors.evergreen, padding: space.md - 1 },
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
