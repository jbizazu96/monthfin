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
import { formatMoney, formatMonth } from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import type { Cents, DebtStrategy } from '@/types';

import {
  compareNote,
  EXTRA_CHOICES,
  extraHeadline,
  runStrategy,
  STRATEGIES,
  type StrategyResult,
} from './logic';
import { useDebtPlanData } from './useDebtPlanData';

/**
 * Debt payoff plan, "Pick your payoff plan" (B1): snowball and avalanche side by side, with
 * the extra paid each month on top of what they pay now. "Use …" saves the plan.
 */
export function CompareScreen() {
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
  // Nothing is picked for them (Josue's rule): empty until they choose, unless a plan is saved.
  const extraCents: Cents | null =
    picked.extraCents !== undefined ? picked.extraCents : (data?.plan?.extraCents ?? null);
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
    title: 'Save this payoff plan?',
    message: 'YES keeps the plan you picked. NO leaves things as they were.',
  });

  if (!session) return null;
  if (!data) return <LoadingScreen tone="linen" />;

  if (data.debts.length === 0) {
    return (
      <Screen>
        <NavHeader left={{ label: 'Back', onPress: () => goBack('/') }} />
        <EmptyState
          icon={<TrendingDown size={28} color={colors.evergreen} strokeWidth={sizes.iconStroke} />}
          title="No debts to plan"
          body="Add the debts you’re paying and we’ll show the fastest way to be debt-free."
          actionLabel="Add a debt"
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
  const name = STRATEGIES.find((s) => s.id === strategy)?.name ?? '';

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
    <Screen footer={<Button label={`Use ${name}`} disabled={!chosen} onPress={use} />}>
      <NavHeader
        title={`${count === 1 ? '1 debt' : `${count} debts`} · ${formatMoney(totalCents, { whole: true })}`}
        left={{ label: 'Back', onPress: () => goBack('/') }}
      />
      <AppText variant="h1" accessibilityRole="header">
        Pick your payoff plan
      </AppText>

      <View style={styles.section}>
        <OptionField
          label={`Extra each month, on top of what you pay now (${formatMoney(data.payingCents, { whole: true })})`}
          placeholder="Pick an amount"
          value={other ? OTHER : extraCents === null ? null : String(extraCents)}
          options={[
            ...choices.map((cents) => ({
              value: String(cents),
              label:
                cents === 0 ? '$0 (no extra)' : `${formatMoney(cents, { whole: true })} a month`,
            })),
            { value: OTHER, label: 'Another amount' },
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
            <AppText variant="label">Your extra amount a month</AppText>
            <MoneyInput
              size="field"
              cents={extraCents}
              placeholder={15000}
              accessibilityLabel="Your extra amount a month"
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
            {other
              ? 'Type the extra amount you can pay each month.'
              : 'Pick an extra amount first ($0 is fine).'}
          </AppText>
        ) : null}
        {headline ? (
          <AppText variant="label" color={chosen ? 'evergreen' : 'amberInk'}>
            {headline}
          </AppText>
        ) : (
          <AppText variant="caption" color="inkMuted">
            Showing what you pay now. Pick an extra amount to see how much sooner you’d be
            debt-free.
          </AppText>
        )}
      </View>

      <View style={large ? styles.cardsStacked : styles.cards} accessibilityRole="radiogroup">
        {STRATEGIES.map((s) => (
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
          accessibilityLabel={`Your payoff plan: ${STRATEGIES.find((x) => x.id === data.plan?.strategy)?.name}${savedResult ? `, debt-free ${formatMonth(savedResult.debtFreeMonth, 'MMMM yyyy')}` : ''}`}
          accessibilityHint="Opens your saved plan"
          onPress={() => router.push('/debt-plan')}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Card style={styles.saved}>
            <View style={styles.flex}>
              <AppText variant="label" color="inkMuted">
                Your payoff plan
              </AppText>
              <AppText variant="bodyStrong">
                {STRATEGIES.find((x) => x.id === data.plan?.strategy)?.name}
                {data.plan.extraCents > 0
                  ? ` · +${formatMoney(data.plan.extraCents, { whole: true })} a month`
                  : ''}
              </AppText>
              {savedResult ? (
                <AppText variant="caption" color="inkMuted">
                  Debt-free {formatMonth(savedResult.debtFreeMonth, 'MMM yyyy')} · next win:{' '}
                  {savedResult.order[0].account.name}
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
    ? `${name}, ${rule}. Debt-free ${month(result.debtFreeMonth)}. Interest paid ${formatMoney(result.interestCents, { whole: true })}. First debt gone ${month(result.firstWinMonth)}.`
    : `${name}, ${rule}. Not with these payments.`;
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
          <Stat label="Debt-free" value={month(result.debtFreeMonth)} />
          <View style={styles.stat}>
            <AppText variant="caption" color="inkMuted">
              Interest paid
            </AppText>
            <Money cents={result.interestCents} whole />
          </View>
          <Stat label="First debt gone" value={month(result.firstWinMonth)} />
          <AppText variant="caption" color="inkMuted">
            {why}
          </AppText>
        </>
      ) : (
        <AppText variant="caption" color="amberInk">
          Not with these payments. Try a bit more extra.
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
