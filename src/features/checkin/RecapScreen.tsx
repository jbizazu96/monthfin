import { router, useLocalSearchParams } from 'expo-router';
import {
  ArrowDownLeft,
  CalendarCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  type LucideIcon,
  PiggyBank,
  ShoppingBag,
  TrendingDown,
  TriangleAlert,
} from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, IconButton, Screen } from '@/components';
import {
  keepPlanForNextMonth,
  reportWriteError,
  snoozeCheckin,
  useAccounts,
  useBalanceEntries,
  useBudgets,
  useCategories,
  useCheckins,
  useCheckinsSettled,
  useMonths,
} from '@/lib/firebase';
import { askYesNo } from '@/lib/dialog';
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
import { categoryColors, colors, radius, sizes, space } from '@/theme';
import { CountUpMoney } from '@/features/home/CountUpMoney';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';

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
  const settled = useCheckinsSettled(hid);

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

  // How much of what came in went back out (spent and saved), for the bar under the numbers.
  const outCents = spending(summary) + summary.savedCents;
  const keptShare =
    summary.incomeCents > 0 && kept >= 0 ? Math.round((kept / summary.incomeCents) * 100) : null;

  return (
    <Screen
      tone="green"
      backdrop={<HeroGradient />}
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
            // The month has ended and this month has no plan of its own yet: keep last month's?
            // YES saves it and stops the reminders; NO keeps a reminder each day until the 5th.
            const planning = addMonthsToKey(month, 1);
            if (planning !== today.slice(0, 7) || (settled ?? []).includes(month)) {
              goBack('/');
              return;
            }
            askYesNo({
              title: t('checkin.keepPlanTitle', { next: nextName }),
              message: t('checkin.keepPlanBody', { next: nextName }),
              onYes: () => {
                keepPlanForNextMonth(
                  hid,
                  month,
                  planning,
                  planForMonth(budgets ?? [], planning),
                  uid,
                ).catch(reportWriteError('keepPlanForNextMonth'));
                goBack('/');
              },
              onNo: () => goBack('/'),
            });
          }}
        />
      </View>

      <Rise order={0}>
        <View style={styles.hero}>
          <View
            style={styles.mark}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <CalendarCheck size={sizes.icon} color={colors.ink} strokeWidth={sizes.iconStroke} />
          </View>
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
                accessibilityLabel={t('checkin.lookBack', {
                  month: monthInText(older, 'MMMM yyyy'),
                })}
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
                accessibilityLabel={t('checkin.lookBack', {
                  month: monthInText(newer, 'MMMM yyyy'),
                })}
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
      </Rise>

      <Rise order={1}>
        {/* With large text the three numbers stack, so their labels never break mid-word. */}
        <View style={large ? styles.tilesStacked : styles.tiles}>
          <Tile
            key={`in-${month}`}
            icon={ArrowDownLeft}
            label={t('checkin.earned')}
            cents={summary.incomeCents}
            large={large}
          />
          <Tile
            key={`out-${month}`}
            icon={ShoppingBag}
            label={t('checkin.spent')}
            cents={spending(summary)}
            large={large}
          />
          {summary.debtPaidCents > 0 || summary.savedCents <= 0 ? (
            <Tile
              key={`debt-${month}`}
              icon={TrendingDown}
              label={t('checkin.debtPaid')}
              cents={summary.debtPaidCents}
              large={large}
            />
          ) : (
            <Tile
              key={`saved-${month}`}
              icon={PiggyBank}
              label={t('checkin.saved')}
              cents={summary.savedCents}
              large={large}
            />
          )}
        </View>
        {keptShare !== null ? (
          <View style={styles.keptBox}>
            <View
              style={styles.bar}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <View style={[styles.barOut, { flex: outCents }]} />
              <View style={[styles.barKept, { flex: Math.max(0, kept) }]} />
            </View>
            <AppText variant="caption" color="onGreenMuted">
              {t('checkin.keptShare', { percent: keptShare })}
            </AppText>
          </View>
        ) : null}
      </Rise>

      {highlights.length > 0 ? (
        <Rise order={2}>
          <Card style={styles.highlights}>
            {highlights.map((highlight) => (
              <HighlightRow key={highlight.kind} highlight={highlight} />
            ))}
          </Card>
        </Rise>
      ) : null}
    </Screen>
  );
}

function Tile({
  icon: Icon,
  label,
  cents,
  large,
}: {
  icon: LucideIcon;
  label: string;
  cents: number;
  large: boolean;
}) {
  return (
    <View style={[styles.tile, large && styles.tileStacked]}>
      <View style={styles.tileTop}>
        <View
          style={styles.tileIcon}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Icon size={14} color={colors.harvest} strokeWidth={sizes.iconStroke} />
        </View>
        <AppText variant="small" color="onGreenMuted">
          {label}
        </AppText>
      </View>
      <CountUpMoney cents={cents} whole color="white" variant="bodyStrong" />
    </View>
  );
}

/** Each highlight's round icon and its colors. */
const HIGHLIGHT_LOOK: Record<
  Highlight['kind'],
  { icon: LucideIcon; tint: keyof typeof categoryColors }
> = {
  best: { icon: Check, tint: 'green' },
  debt: { icon: TrendingDown, tint: 'blue' },
  saved: { icon: PiggyBank, tint: 'teal' },
  over: { icon: TriangleAlert, tint: 'clay' },
};

function HighlightRow({ highlight }: { highlight: Highlight }) {
  const over = highlight.kind === 'over';
  const look = HIGHLIGHT_LOOK[highlight.kind];
  const Icon = look.icon;
  const tint = categoryColors[look.tint];
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`${highlight.title}. ${highlight.body}`}
    >
      <View style={[styles.icon, { backgroundColor: over ? colors.overWash : tint.bg }]}>
        <Icon
          size={sizes.iconSmall}
          color={over ? colors.overInk : tint.fg}
          strokeWidth={sizes.iconStroke}
        />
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
  mark: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.harvest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileTop: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  tileStacked: {
    flex: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
  tileIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.evergreenDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keptBox: { gap: space.xs, marginTop: space.md },
  bar: {
    flexDirection: 'row',
    height: 8,
    gap: 2,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  barOut: { backgroundColor: colors.evergreen700 },
  barKept: { backgroundColor: colors.harvest },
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
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
