import { router, useLocalSearchParams } from 'expo-router';
import { Check, ChevronLeft, ChevronRight, PiggyBank, TrendingDown } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, IconButton, Money, Screen } from '@/components';
import {
  reportWriteError,
  snoozeCheckin,
  useAccounts,
  useBalanceEntries,
  useBudgets,
  useCategories,
  useCheckins,
  useMonths,
} from '@/lib/firebase';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { useToday } from '@/lib/hooks/useToday';
import {
  addMonthsToKey,
  emptySummary,
  formatMoney,
  formatMonth,
  isValidMonthKey,
  monthInText,
  spending,
} from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { goBack } from '@/lib/navigation';
import { colors, radius, sizes, space } from '@/theme';

import { planForMonth } from '@/features/activity/logic';

import {
  checkinChoices,
  checkinMonth,
  debtChange,
  keptCents,
  recapHighlights,
  snoozeUntil,
  type Highlight,
} from './logic';
import { StepDots } from './StepDots';
import { t, useT } from '@/lib/i18n';

const money = (cents: number) => formatMoney(cents, { whole: true });

/** Mockup 15: how the month went, before planning the next one. */
export function RecapScreen() {
  useT();
  const large = useLargeText();
  const params = useLocalSearchParams<{ month?: string }>();
  const today = useToday();
  const month = params.month && isValidMonthKey(params.month) ? params.month : checkinMonth(today);
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const months = useMonths(hid);
  const categories = useCategories(hid);
  const budgets = useBudgets(hid);
  const accounts = useAccounts(hid);
  const balanceEntries = useBalanceEntries(hid);
  const checkins = useCheckins(hid);

  if (!session) return null;
  const uid = session.user.uid;
  // Months that can be looked back at, newest first (missed months can be made up).
  const choices = checkinChoices(today, months ?? {});
  const index = choices.indexOf(month);
  const older = index >= 0 ? choices[index + 1] : undefined;
  const newer = index > 0 ? choices[index - 1] : undefined;
  const alreadyDone = (checkins ?? []).includes(month);
  const summary = months?.[month] ?? emptySummary();
  const before = months?.[addMonthsToKey(month, -1)];
  const kept = keptCents(summary);
  const name = monthInText(month, 'MMMM');
  const nextName = monthInText(addMonthsToKey(month, 1), 'MMMM');
  const finished = month < today.slice(0, 7);
  const highlights = recapHighlights({
    categories: categories ?? [],
    planned: planForMonth(budgets ?? [], month),
    summary,
    debt: debtChange(accounts ?? [], balanceEntries ?? [], month),
    money,
  });

  let compare = '';
  if (before && before.entryCount > 0) {
    const diff = kept - keptCents(before);
    const beforeName = monthInText(addMonthsToKey(month, -1), 'MMMM');
    compare =
      diff === 0
        ? t('checkin.sameAs', { month: beforeName })
        : t(diff > 0 ? 'checkin.moreThan' : 'checkin.lessThan', {
            amount: money(Math.abs(diff)),
            month: beforeName,
          });
  }

  return (
    <Screen
      tone="green"
      footer={
        <>
          <StepDots step={1} onGreen />
          <Button
            variant="celebration"
            label={t('checkin.planMonth', { month: nextName })}
            onPress={() => router.push({ pathname: '/checkin/plan', params: { month } })}
          />
        </>
      }
    >
      <View style={styles.top}>
        <AppText variant="label" color="onGreenMuted" style={styles.flex}>
          {t('checkin.stepOne')}
        </AppText>
        <Button
          variant="textOnGreen"
          label={t('checkin.later')}
          accessibilityHint={t('checkin.laterHint')}
          onPress={() => {
            // Not awaited: hides the Home card for a couple of days, on every phone of yours.
            snoozeCheckin(uid, snoozeUntil(today)).catch(reportWriteError('snoozeCheckin'));
            goBack('/');
          }}
        />
      </View>

      <View style={styles.hero}>
        <View style={styles.monthRow}>
          {older ? (
            <IconButton
              icon={
                <ChevronLeft
                  size={sizes.icon}
                  color={colors.white}
                  strokeWidth={sizes.iconStroke}
                />
              }
              accessibilityLabel={t('checkin.lookBack', { month: monthInText(older, 'MMMM yyyy') })}
              onPress={() => router.setParams({ month: older })}
            />
          ) : null}
          <AppText color="onGreenMuted" style={styles.flex}>
            {t(finished ? 'checkin.isDone' : 'checkin.almostDone', {
              month: formatMonth(month, 'MMMM'),
            })}
          </AppText>
          {newer ? (
            <IconButton
              icon={
                <ChevronRight
                  size={sizes.icon}
                  color={colors.white}
                  strokeWidth={sizes.iconStroke}
                />
              }
              accessibilityLabel={t('checkin.lookBack', { month: monthInText(newer, 'MMMM yyyy') })}
              onPress={() => router.setParams({ month: newer })}
            />
          ) : null}
        </View>
        {summary.entryCount === 0 ? (
          <AppText variant="h1" color="white" accessibilityRole="header">
            {t('checkin.nothingLogged', { month: name })}
          </AppText>
        ) : (
          <AppText variant="h1" color="white" accessibilityRole="header">
            {kept >= 0 ? t('checkin.youKept') : t('checkin.moneyLeft')}
            <AppText variant="h1" color={kept >= 0 ? 'harvest' : 'overRed'}>
              {kept >= 0 ? money(kept) : `-${money(-kept)}`}
            </AppText>
            {kept >= 0 ? t('checkin.thisMonth') : ''}
          </AppText>
        )}
        {compare ? <AppText color="onGreenMuted">{compare}</AppText> : null}
        {alreadyDone ? (
          <AppText color="onGreenMuted">{t('checkin.alreadyDone', { month: nextName })}</AppText>
        ) : null}
      </View>

      {/* With large text the three numbers stack, so their labels never break mid-word. */}
      <View style={large ? styles.tilesStacked : styles.tiles}>
        <Tile label={t('checkin.earned')} cents={summary.incomeCents} />
        <Tile label={t('checkin.spent')} cents={spending(summary)} />
        {summary.debtPaidCents > 0 || summary.savedCents <= 0 ? (
          <Tile label={t('checkin.debtPaid')} cents={summary.debtPaidCents} />
        ) : (
          <Tile label={t('checkin.saved')} cents={summary.savedCents} />
        )}
      </View>

      {highlights.length > 0 ? (
        <Card style={styles.highlights}>
          {highlights.map((highlight) => (
            <HighlightRow key={highlight.kind} highlight={highlight} />
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

function Tile({ label, cents }: { label: string; cents: number }) {
  return (
    <View style={styles.tile}>
      <AppText variant="small" color="onGreenMuted">
        {label}
      </AppText>
      <Money cents={cents} whole color="white" variant="bodyStrong" />
    </View>
  );
}

function HighlightRow({ highlight }: { highlight: Highlight }) {
  const over = highlight.kind === 'over';
  const iconProps = {
    size: sizes.iconSmall,
    color: colors.evergreen,
    strokeWidth: sizes.iconStroke,
  };
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`${highlight.title}. ${highlight.body}`}
    >
      <View style={[styles.icon, over && styles.iconOver]}>
        {highlight.kind === 'best' ? <Check {...iconProps} /> : null}
        {highlight.kind === 'debt' ? <TrendingDown {...iconProps} /> : null}
        {highlight.kind === 'saved' ? <PiggyBank {...iconProps} /> : null}
        {over ? (
          <AppText variant="bodyStrong" color="overInk">
            !
          </AppText>
        ) : null}
      </View>
      <View style={styles.flex}>
        <AppText variant="bodyStrong">{highlight.title}</AppText>
        <AppText variant="caption" color="inkMuted">
          {highlight.body}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1, gap: 2 },
  hero: { gap: space.sm },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: sizes.touchTarget,
  },
  tiles: { flexDirection: 'row', gap: space.sm },
  tilesStacked: { gap: space.sm },
  tile: {
    flex: 1,
    gap: 2,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.evergreen700,
  },
  highlights: { gap: space.lg, borderRadius: radius.xl },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.mintWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconOver: { backgroundColor: colors.overWash },
});
