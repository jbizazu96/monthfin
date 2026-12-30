import { GlassView } from 'expo-glass-effect';
import { router, useFocusEffect } from 'expo-router';
import {
  Banknote,
  Calculator,
  Check,
  ChevronRight,
  Flame,
  Plus,
  ShoppingBag,
  Target,
  TrendingDown,
  type LucideIcon,
} from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  EmptyState,
  LoadingScreen,
  Money,
  ProgressBar,
  Screen,
} from '@/components';
import { useFeature } from '@/lib/appConfig';
import { useLargeText } from '@/lib/hooks/useLargeText';
import {
  reportWriteError,
  snoozeCheckin,
  useAccounts,
  useBalanceEntries,
  useBudgets,
  useCategories,
  useCheckinsSettled,
  useCheckinSnooze,
  useDebtPlan,
  useEntriesOn,
  useGoals,
  useMonth,
  useMonths,
  useRecurring,
  logNothingSpent,
  useStreak,
} from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import {
  addMonthsToKey,
  emptySummary,
  formatMoney,
  formatMonth,
  isDebtAccount,
  monthInText,
  monthOfDateKey,
  carried,
  moneyAvailable,
  spending,
  totalDebt,
  progressPercent,
} from '@/lib/money';
import { useT } from '@/lib/i18n';
import { useHousehold } from '@/lib/session';
import { liveStreak, loggedToday } from '@/lib/streak';
import { categoryColors, colors, radius, sizes, space } from '@/theme';
import type { Goal, RecurringItem } from '@/types';

import { BillHintCard } from '@/features/bills/BillHintCard';
import { useWriteLocked } from '@/lib/paywall';
import { PaidSheet } from '@/features/bills/PaidSheet';
import { planForMonth } from '@/features/activity/logic';
import { AskCoachCard } from '@/features/coach/AskCoachCard';
import { mostOverCategory, suggestions } from '@/features/coach/logic';
import { goalStatus, type GoalStatus } from '@/features/goals/logic';
import { ProNoticeCard } from '@/features/pro/ProNoticeCard';
import { InvitePartnerCard } from '@/features/settings/InvitePartnerCard';

import { HomeAsks } from './asks/HomeAsks';
import { checkinAskKey } from './asks/logic';
import { useAskFirst } from './asks/useAskFirst';
import { AppNoticeCard } from './AppNoticeCard';
import { CountUpMoney } from './CountUpMoney';
import { useGlass } from '@/components/glass';
import { GoalRing } from './GoalRing';
import { GoalIcon } from '@/features/goals/GoalIcon';
import { HomeTour } from '@/features/tour/HomeTour';
import { TourSpot } from '@/features/tour/TourSpot';
import { HeroGradient } from './HeroGradient';
import { Rise } from './Rise';
import { YearReviewCard } from '@/features/report/YearReviewCard';
import { nextWin, type NextWin } from '@/features/debtPlan/logic';
import { checkinMonth, shouldOfferCheckin, snoozeUntil } from '@/features/checkin/logic';
import { EntryRow, entryNames } from '@/features/entries/EntryRow';
import { useGoalPlanBackfill } from '@/features/goals/useGoalPlanBackfill';
import { useOrphanSavingsCleanup } from '@/features/goals/useOrphanSavingsCleanup';

import {
  billsDueSoon,
  dateBadge,
  dueLabel,
  goalChip,
  goalsWithMoneyFirst,
  homeGoals,
  greeting,
  heroBar,
  rotatingQuestion,
  todayLine,
  todayTotals,
} from './logic';

/** How many bills Home lists before "View more" (the Bills page has the rest). */
const MAX_BILLS = 5;
/** How many of today's entries Home lists before "View more" (All entries has the rest). */
const MAX_TODAY = 10;
/** Home shows this many goals (those with money first), then "View all goals" opens the Goals page (Josue's rule). */
const MAX_GOALS = 3;

/**
 * Mockup 11: Home. Reads the month summary doc (not every entry) for the green card,
 * so it stays fast as entries grow. Everything updates live, offline included.
 */
/** Where Home's Ask Coach question starts this launch (Josue's rule: not the same every time). */
const QUESTION_START = Math.floor(Math.random() * 1000);

export function HomeScreen() {
  const t = useT();
  // Parts the admin dashboard can turn off for everyone.
  const bigPurchase = useFeature('bigPurchase');
  const debtPlanTool = useFeature('debtPlan');
  const loanCalculator = useFeature('loanCalculator');
  const payCalculator = useFeature('payCalculator');
  const billHints = useFeature('billHints');
  const locked = useWriteLocked();
  const yearReview = useFeature('yearReview');
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const today = useToday();
  const month = monthOfDateKey(today);
  const summary = useMonth(hid, month);
  const todays = useEntriesOn(hid, today);
  const recurring = useRecurring(hid);
  const categories = useCategories(hid);
  const accounts = useAccounts(hid);
  const balanceEntries = useBalanceEntries(hid);
  const goals = useGoals(hid);
  const debtPlan = useDebtPlan(hid);
  const months = useMonths(hid);
  // Checked in, or last month's plan kept: no card.
  const checkins = useCheckinsSettled(hid);
  const snoozedUntil = useCheckinSnooze(session?.user.uid ?? '');
  const streak = useStreak(session?.user.uid ?? '');
  const budgets = useBudgets(hid);
  const large = useLargeText();
  // Counts the times Home comes into view, so Ask Coach shows a different question each time.
  const [visits, setVisits] = useState(0);
  useFocusEffect(useCallback(() => setVisits((n) => n + 1), []));
  // The bill whose Paid was tapped: its popup asks what was really paid.
  const [paying, setPaying] = useState<RecurringItem | null>(null);
  useGoalPlanBackfill(hid, goals, accounts, balanceEntries);
  useOrphanSavingsCleanup(hid);

  if (!session) return null;
  // Wait for this month's numbers, so Home never flashes "$0 left" or "Nothing spent".
  if (summary === undefined || todays === undefined) return <LoadingScreen />;
  const uid = session.user.uid;
  const totals = summary ?? emptySummary();
  // What's still there: the month's own money left plus anything carried over into it.
  const left = moneyAvailable(totals);
  const spent = spending(totals);
  const hasDebts = (accounts ?? []).some(isDebtAccount);
  const debtLeft = totalDebt(accounts ?? [], balanceEntries ?? []);
  const dueBills = billsDueSoon(recurring ?? [], today);
  const bills = dueBills.slice(0, MAX_BILLS);
  const names = entryNames(categories ?? [], accounts ?? [], session.household.members);
  const nothingYet = totals.entryCount === 0 && (todays ?? []).length === 0;
  const offerCheckin =
    months !== undefined &&
    checkins !== undefined &&
    snoozedUntil !== undefined &&
    shouldOfferCheckin(today, checkins, months);

  const win =
    debtPlan && accounts && balanceEntries && recurring
      ? nextWin(debtPlan, accounts, balanceEntries, recurring, month)
      : null;

  const streakDays = streak ? liveStreak(streak, today) : 0;
  const doneToday = loggedToday(streak, today);
  const bar = heroBar(totals.incomeCents, spent + totals.savedCents, carried(totals));
  const todayText = todayLine(todayTotals(todays ?? []));
  const coachQuestion = rotatingQuestion(
    suggestions(
      mostOverCategory(categories ?? [], totals.byCategory, planForMonth(budgets ?? [], month)),
      hasDebts,
      (goals ?? []).length > 0,
    ),
    // A different question each time Home comes into view, from a random start each app launch.
    visits + QUESTION_START,
  );
  // Each goal's pace ("On track", "Needs $80 more a month"), as the Goals page works it out.
  // Goals with money in them come first; those whose amount for this month is in leave Home.
  const goalRows = goalsWithMoneyFirst(
    (goals ?? []).map((goal) => ({
      goal,
      status: goalStatus(goal, accounts ?? [], balanceEntries ?? [], recurring ?? [], month),
    })),
  );
  const homeGoalRows = homeGoals(goalRows);
  const shownGoals = homeGoalRows.shown.slice(0, MAX_GOALS);
  const hiddenGoals = goalRows
    .filter((row) => !shownGoals.includes(row))
    .map((row) => row.goal.name);

  return (
    <Screen startOnTop keepPlace underTabBar edges={['top']} contentStyle={styles.content}>
      {/* With large text the streak tag goes under the month, so "December" never breaks. */}
      <Rise order={0}>
        <View style={large ? styles.headerStack : styles.headerRow}>
          <View style={large ? undefined : styles.flex}>
            <AppText variant="caption" color="inkMuted">
              {t('home.hello', {
                greeting: greeting(new Date().getHours()),
                name: session.profile.name,
              })}
            </AppText>
            <AppText variant="h2" accessibilityRole="header">
              {formatMonth(month, 'MMMM')}
            </AppText>
          </View>
          {streakDays >= 2 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('home.streak', { count: streakDays })}
              accessibilityHint={t('components.opensWins')}
              onPress={() => router.push('/wins')}
              style={styles.streakChip}
            >
              <Flame size={14} color={colors.amberInk} strokeWidth={sizes.iconStroke} />
              <AppText variant="label" color="amberInk">
                {t('home.streak', { count: streakDays })}
              </AppText>
            </Pressable>
          ) : null}
        </View>
      </Rise>

      <Rise order={1}>
        <TourSpot name="money">
          <Card tone="green" style={styles.hero}>
            <HeroGradient />
            <AppText variant="caption" color="onGreenMuted">
              {t('home.moneyLeft')}
            </AppText>
            <CountUpMoney
              // Counts up from $0 each time Home comes into view, like Activity's month card.
              key={visits}
              cents={left}
              variant="display"
              color={left >= 0 ? 'white' : 'overRed'}
            />
            <ProgressBar
              value={bar.share}
              tone={bar.over ? 'overOnGreen' : 'harvest'}
              onGreen
              accessibilityLabel={t('home.incomeUsed')}
            />
            {bar.line ? (
              <AppText variant="caption" color={bar.over ? 'overRed' : 'onGreenMuted'}>
                {bar.line}
              </AppText>
            ) : null}
            <View style={large ? styles.statsStacked : styles.stats}>
              <Stat label={t('home.spent')} cents={spent} replay={visits} />
              <Stat label={t('home.saved')} cents={totals.savedCents} replay={visits} />
              {hasDebts ? (
                <Stat label={t('home.debtLeft')} cents={debtLeft} replay={visits} />
              ) : (
                <Stat label={t('home.debtPaid')} cents={totals.debtPaidCents} replay={visits} />
              )}
            </View>
          </Card>
        </TourSpot>
      </Rise>

      <AppNoticeCard />
      <ProNoticeCard />
      <InvitePartnerCard />
      <AskCoachCard question={coachQuestion} />
      {months && yearReview ? <YearReviewCard uid={uid} months={months} /> : null}

      <Rise order={2}>
        <View style={styles.section}>
          <AppText variant="h2" accessibilityRole="header">
            {t('home.planAhead')}
          </AppText>
          <TourSpot name="planAhead" style={styles.tools}>
            {bigPurchase ? (
              <PlanTool
                label={t('home.bigPurchase')}
                sub={t('home.bigPurchaseSub')}
                hint={t('home.bigPurchaseHint')}
                icon={ShoppingBag}
                tint={categoryColors.amber}
                onPress={() => router.push('/purchase/new')}
              />
            ) : null}
            {debtPlanTool ? (
              <PlanTool
                label={t('home.debtPlan')}
                sub={t('home.debtPlanSub')}
                hint={t('home.debtPlanHint')}
                icon={TrendingDown}
                tint={categoryColors.green}
                onPress={() => router.push('/debt-plan/compare')}
              />
            ) : null}
            {loanCalculator ? (
              <PlanTool
                label={t('home.loan')}
                sub={t('home.loanSub')}
                hint={t('home.loanHint')}
                icon={Calculator}
                tint={categoryColors.blue}
                onPress={() => router.push('/loan-calculator')}
              />
            ) : null}
            {payCalculator ? (
              <PlanTool
                label={t('home.pay')}
                sub={t('home.paySub')}
                hint={t('home.payHint')}
                icon={Banknote}
                tint={categoryColors.purple}
                onPress={() => router.push('/pay')}
              />
            ) : null}
          </TourSpot>
          {win ? <NextWinCard win={win} /> : null}
        </View>
      </Rise>

      {offerCheckin ? (
        <CheckinCard
          uid={uid}
          month={checkinMonth(today)}
          snoozed={!!snoozedUntil && today < snoozedUntil}
          today={today}
          onLater={() =>
            snoozeCheckin(uid, snoozeUntil(today)).catch(reportWriteError('snoozeCheckin'))
          }
        />
      ) : null}

      {billHints && !locked ? <BillHintCard hid={hid} uid={uid} today={today} /> : null}
      <PaidSheet hid={hid} uid={uid} today={today} item={paying} onClose={() => setPaying(null)} />

      {bills.length > 0 ? (
        <Rise order={3}>
          <View style={styles.section}>
            <SectionHeader title={t('home.billsComing')} onSeeAll={() => router.push('/bills')} />
            {bills.map((bill) => (
              <BillRow key={bill.id} bill={bill} today={today} onPaid={() => setPaying(bill)} />
            ))}
            {dueBills.length > MAX_BILLS ? (
              <Button
                variant="text"
                label={t('home.moreBills', { count: dueBills.length - MAX_BILLS })}
                accessibilityHint={t('home.opensBills')}
                onPress={() => router.push('/bills')}
              />
            ) : null}
          </View>
        </Rise>
      ) : null}

      {goalRows.length > 0 ? (
        <Rise order={4}>
          <View style={styles.section}>
            <SectionHeader title={t('home.goals')} onSeeAll={() => router.push('/goals')} />
            {shownGoals.map(({ goal, status }) => (
              <GoalCard key={goal.id} goal={goal} status={status} />
            ))}
            {homeGoalRows.allCovered ? (
              <AllGoalsCard
                count={goalRows.length}
                hidden={hiddenGoals}
                coveredMonth={monthInText(month, 'MMMM')}
              />
            ) : hiddenGoals.length > 0 ? (
              <AllGoalsCard count={goalRows.length} hidden={hiddenGoals} />
            ) : null}
          </View>
        </Rise>
      ) : null}

      <Rise order={5}>
        {nothingYet ? (
          <Card>
            <EmptyState
              icon={
                <Plus size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
              }
              title={t('home.emptyTitle')}
              body={t('home.emptyBody')}
              actionLabel={t('home.logExpense')}
              onAction={() => router.push('/add')}
            />
          </Card>
        ) : (
          <View style={styles.section}>
            <SectionHeader
              title={t('dates.today')}
              detail={todayText}
              seeAllLabel={t('home.seeAllEntries')}
              onSeeAll={() => router.push('/entries')}
            />
            {(todays ?? []).length === 0 ? (
              <Card style={styles.emptyToday}>
                <AppText color="inkMuted">
                  {doneToday ? t('home.streakSafe') : t('home.nothingYet')}
                </AppText>
                {doneToday ? null : (
                  <Button
                    variant="secondary"
                    label={t('home.nothingSpent')}
                    accessibilityHint={t('home.nothingSpentHint')}
                    onPress={() => logNothingSpent(uid).catch(reportWriteError('logNothingSpent'))}
                  />
                )}
              </Card>
            ) : (
              <Card flush>
                {(todays ?? []).slice(0, MAX_TODAY).map((entry, index) => (
                  <EntryRow key={entry.id} entry={entry} names={names} divider={index > 0} />
                ))}
                {(todays ?? []).length > MAX_TODAY ? (
                  <View style={styles.viewMore}>
                    <Button
                      variant="text"
                      label={t('home.moreToday', { count: (todays ?? []).length - MAX_TODAY })}
                      accessibilityHint={t('home.opensEntries')}
                      onPress={() => router.push('/entries')}
                    />
                  </View>
                ) : null}
              </Card>
            )}
          </View>
        )}
      </Rise>
      <HomeAsks uid={uid} />
      <HomeTour
        uid={uid}
        planAhead={bigPurchase || debtPlanTool || loanCalculator || payCalculator}
      />
    </Screen>
  );
}

/**
 * Near the end of a month (and early in the next): look back and plan the next one. A popup asks
 * first; after "Later" this card stays on Home ("Later" on the card hides it for 2 days).
 */
function CheckinCard({
  uid,
  month,
  today,
  snoozed,
  onLater,
}: {
  uid: string;
  month: string;
  today: string;
  snoozed: boolean;
  onLater: () => void;
}) {
  const t = useT();
  const name = formatMonth(month, 'MMMM');
  const finished = month < today.slice(0, 7);
  const title = t(finished ? 'home.checkinDone' : 'home.checkinAlmost', { month: name });
  const message = t('home.checkinBody', { next: monthInText(addMonthsToKey(month, 1), 'MMMM') });
  const start = () => router.push({ pathname: '/checkin/recap', params: { month } });
  const showCard = useAskFirst(uid, {
    kind: 'checkin',
    key: checkinAskKey(month, today),
    title,
    message,
    confirmLabel: t('home.startCheckin'),
    onConfirm: start,
  });
  if (!showCard || snoozed) return null;
  return (
    <Card tone="mint" style={styles.checkin}>
      <AppText variant="h2" accessibilityRole="header">
        {title}
      </AppText>
      <AppText color="inkMuted">{message}</AppText>
      <Button label={t('home.startCheckin')} onPress={start} />
      <Button
        variant="text"
        label={t('home.later')}
        accessibilityHint={t('home.laterHint')}
        onPress={onLater}
      />
    </Card>
  );
}

/** A "Plan ahead" tool: icon and name in a small card. New tools go in this row. */
function PlanTool({
  label,
  sub,
  hint,
  icon: Icon,
  tint,
  onPress,
}: {
  label: string;
  /** A few words under the name: "Can we afford it?". */
  sub: string;
  hint: string;
  icon: LucideIcon;
  /** The round icon's colors. */
  tint: { bg: string; fg: string };
  onPress: () => void;
}) {
  // With large text the three small cards don't fit side by side (words would break in the
  // middle), so each tool takes a full-width row, icon beside the name.
  const large = useLargeText();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => [
        large ? styles.toolWrapWide : styles.toolWrap,
        pressed && styles.goalPressed,
      ]}
    >
      <Card style={large ? styles.toolWide : styles.tool}>
        <View style={[styles.toolIcon, { backgroundColor: tint.bg }]}>
          <Icon size={sizes.iconSmall} color={tint.fg} strokeWidth={sizes.iconStroke} />
        </View>
        <View style={styles.flex}>
          <AppText variant="label">{label}</AppText>
          <AppText variant="caption" color="inkMuted">
            {sub}
          </AppText>
        </View>
      </Card>
    </Pressable>
  );
}

/** "Next win: Percy paid off", with a months countdown. Opens the payoff order. */
function NextWinCard({ win }: { win: NextWin }) {
  const t = useT();
  const away = t('home.months', { count: win.monthsAway });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('home.nextWinLabel', { name: win.name, away, detail: win.detail })}
      accessibilityHint={t('home.opensPlan')}
      onPress={() => router.push('/debt-plan')}
      style={({ pressed }) => pressed && styles.goalPressed}
    >
      <Card style={styles.billRow}>
        <View style={styles.badge}>
          <AppText variant="bodyStrong" color="evergreen" maxFontSizeMultiplier={1.3}>
            {win.monthsAway}
          </AppText>
          <AppText variant="small" color="evergreen" maxFontSizeMultiplier={1.3}>
            {t('home.mo')}
          </AppText>
        </View>
        <View style={styles.flex}>
          <AppText variant="bodyStrong">{t('home.nextWin', { name: win.name })}</AppText>
          <AppText variant="caption" color="inkMuted">
            {win.detail}
          </AppText>
        </View>
      </Card>
    </Pressable>
  );
}

/** A section title with "See all" on the right. */
function SectionHeader({
  title,
  detail,
  seeAllLabel,
  onSeeAll,
}: {
  title: string;
  /** A short line after the title: "$650 out · $450 in". */
  detail?: string | null;
  seeAllLabel?: string;
  onSeeAll: () => void;
}) {
  const t = useT();
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.flex}>
        <AppText variant="h2" accessibilityRole="header">
          {title}
        </AppText>
        {detail ? (
          <AppText variant="caption" color="inkMuted">
            {detail}
          </AppText>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={seeAllLabel ?? t('home.seeAllOf', { title: title.toLowerCase() })}
        onPress={onSeeAll}
        hitSlop={10}
      >
        <AppText variant="label" color="evergreen">
          {t('home.seeAll')}
        </AppText>
      </Pressable>
    </View>
  );
}

/**
 * Under the first goals on Home: a card shaped like theirs that opens the Goals page, in glass
 * (Josue's request): Apple's clear glass on iOS 26, else see-through white with a thin edge.
 */
/**
 * Opens the Goals page: "View all 6 goals" with the ones not shown, or, when every goal got its
 * amount this month (`coveredMonth`), "All your goals are covered for December".
 */
function AllGoalsCard({
  count,
  hidden,
  coveredMonth,
}: {
  count: number;
  hidden: string[];
  coveredMonth?: string;
}) {
  const t = useT();
  const large = useLargeText();
  const glass = useGlass();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        coveredMonth
          ? t('goals.allCovered', { month: coveredMonth })
          : t('home.allGoals', { count })
      }
      accessibilityHint={t('home.opensGoals')}
      onPress={() => router.push('/goals')}
      style={({ pressed }) => pressed && styles.goalPressed}
    >
      <View style={[styles.goal, styles.allGoals, glass ? styles.allGoalsClear : null]}>
        {glass ? (
          <GlassView
            glassEffectStyle="regular"
            isInteractive
            style={[StyleSheet.absoluteFill, styles.allGoalsGlass]}
          />
        ) : null}
        <View style={styles.allGoalsIcon}>
          {coveredMonth ? (
            <Check size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
          ) : (
            <Target size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
          )}
        </View>
        <View style={styles.goalText}>
          <AppText variant="bodyStrong" color="evergreen">
            {coveredMonth
              ? t('goals.allCovered', { month: coveredMonth })
              : t('home.allGoals', { count })}
          </AppText>
          <AppText
            variant="caption"
            color="inkMuted"
            numberOfLines={large || coveredMonth ? undefined : 1}
          >
            {coveredMonth
              ? t('goals.allCoveredBody')
              : t('home.moreGoals', { count: hidden.length, names: hidden.join(', ') })}
          </AppText>
        </View>
        <ChevronRight
          size={sizes.iconSmall}
          color={colors.evergreen}
          strokeWidth={sizes.iconStroke}
        />
      </View>
    </Pressable>
  );
}

function GoalCard({ goal, status }: { goal: Goal; status: GoalStatus }) {
  const large = useLargeText();
  const t = useT();
  const chip = goalChip(goal, status);
  const percent = progressPercent(status.share);
  const label = t(goal.type === 'pay_off' ? 'home.goalPaid' : 'home.goalSaved', {
    name: goal.name,
    done: formatMoney(status.doneCents, { whole: true }),
    target: formatMoney(status.targetCents, { whole: true }),
  });
  function open() {
    // A savings goal opens "Add to a goal"; a pay-off goal opens its debt.
    if (goal.type === 'save') {
      router.push({ pathname: '/goals/[id]/deposit', params: { id: goal.id } });
    } else if (goal.accountId) {
      router.push({ pathname: '/debts/[id]', params: { id: goal.accountId } });
    }
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${chip.text}`}
      accessibilityHint={t(goal.type === 'save' ? 'home.goalHintSave' : 'home.goalHintDebt')}
      onPress={open}
      style={({ pressed }) => pressed && styles.goalPressed}
    >
      <Card tone="mint" style={large ? styles.goalStacked : styles.goal}>
        <GoalRing share={status.share}>
          <GoalIcon goal={goal} />
        </GoalRing>
        <View style={styles.goalText}>
          <View style={large ? styles.goalTopStacked : styles.goalTop}>
            <AppText variant="bodyStrong" style={styles.flex} numberOfLines={large ? undefined : 1}>
              {goal.name}
            </AppText>
            <AppText variant="label" color="evergreen">
              {`${percent}%`}
            </AppText>
          </View>
          <AppText variant="caption" color="inkMuted">
            {formatMoney(status.doneCents, { whole: true })}{' '}
            {t('home.ofAmount', { amount: formatMoney(status.targetCents, { whole: true }) })}
            {status.reached
              ? ''
              : ` · ${t('home.byMonth', { month: monthInText(goal.targetDate, 'MMM yyyy') })}`}
          </AppText>
          <View style={[styles.goalChip, chip.tone === 'warn' && styles.goalChipWarn]}>
            <AppText variant="small" color={chip.tone === 'warn' ? 'amberInk' : 'evergreen'}>
              {chip.text}
            </AppText>
          </View>
        </View>
      </Card>
    </Pressable>
  );
}

/** One of the small numbers on the green card; counts up with the big one (same `replay`). */
function Stat({ label, cents, replay }: { label: string; cents: number; replay: number }) {
  // With large text the three numbers stack, each on its own line.
  const large = useLargeText();
  return (
    <View style={large ? styles.statRow : styles.stat}>
      <AppText variant="small" color="onGreenMuted">
        {label}
      </AppText>
      <CountUpMoney key={replay} cents={cents} whole color="white" variant="bodyStrong" />
    </View>
  );
}

function BillRow({
  bill,
  today,
  onPaid,
}: {
  bill: RecurringItem;
  today: string;
  onPaid: () => void;
}) {
  const badge = dateBadge(bill.nextDate);
  const large = useLargeText();
  const late = bill.nextDate < today;
  const t = useT();
  const kind = bill.template.type === 'debt_payment' ? t('entryTypes.debt_payment') : null;
  const paidButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('home.markPaid', { name: bill.name })}
      onPress={onPaid}
      hitSlop={6}
      style={({ pressed }) => [
        styles.paid,
        large && styles.paidUnder,
        pressed && styles.paidPressed,
      ]}
    >
      <AppText variant="label" color="evergreen">
        {t('home.paid')}
      </AppText>
    </Pressable>
  );
  return (
    <Card style={styles.billRow}>
      <View style={[styles.badge, late && styles.badgeLate]} importantForAccessibility="no">
        <AppText
          variant="small"
          color={late ? 'amberInk' : 'evergreen'}
          maxFontSizeMultiplier={1.3}
        >
          {badge.month}
        </AppText>
        <AppText
          variant="bodyStrong"
          color={late ? 'amberInk' : 'evergreen'}
          maxFontSizeMultiplier={1.3}
        >
          {badge.day}
        </AppText>
      </View>
      <View style={styles.flex}>
        <AppText variant="bodyStrong" numberOfLines={large ? undefined : 1}>
          {bill.name}
        </AppText>
        <AppText variant="caption" color={late ? 'amberInk' : 'inkMuted'}>
          {kind && !late ? kind : dueLabel(bill.nextDate, today)}
        </AppText>
        {large ? <Money cents={bill.template.amountCents} variant="bodyStrong" /> : null}
        {/* With large text, Paid goes under the amount so the words beside it never break. */}
        {large ? paidButton : null}
      </View>
      {large ? null : <Money cents={bill.template.amountCents} variant="bodyStrong" />}
      {large ? null : paidButton}
    </Card>
  );
}

const styles = StyleSheet.create({
  // Room at the bottom so the + button never covers the last row.
  content: { paddingBottom: sizes.fab + space.xxl },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  headerStack: { alignItems: 'flex-start', gap: space.sm },
  streakChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    backgroundColor: colors.amberWash,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    minHeight: sizes.touchTarget,
  },
  emptyToday: { gap: space.md },
  hero: { gap: space.sm },
  stats: { flexDirection: 'row', marginTop: space.xs },
  statsStacked: { marginTop: space.xs, gap: space.xs },
  stat: { flex: 1, gap: 2 },
  statRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  section: { gap: space.sm },
  checkin: { gap: space.sm },
  viewMore: { borderTopWidth: 1, borderTopColor: colors.divider },
  allGoals: {
    borderRadius: radius.lg,
    padding: space.lg,
    backgroundColor: colors.cardGlass,
    borderWidth: 1,
    borderColor: colors.glassEdge,
  },
  allGoalsClear: { backgroundColor: 'transparent', borderWidth: 0 },
  allGoalsGlass: { borderRadius: radius.lg },
  allGoalsIcon: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: colors.mintWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  // Two a row (a 2 x 2 grid with four tools).
  toolWrap: { flexGrow: 1, flexBasis: '45%' },
  // flexGrow: tiles side by side are as tall as each other.
  tool: { gap: space.sm, minHeight: 88, flexGrow: 1 },
  toolIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolWrapWide: { flexBasis: '100%' },
  toolWide: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  goalPressed: { opacity: 0.8 },
  goal: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  goalStacked: { gap: space.sm },
  goalText: { flex: 1, gap: 4 },
  goalTop: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  goalChip: {
    alignSelf: 'flex-start',
    backgroundColor: colors.card,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
  },
  goalChipWarn: { backgroundColor: colors.amberWash },
  goalTopStacked: { gap: space.xs },
  flex: { flex: 1, gap: 2 },
  billRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  badge: {
    minWidth: 44,
    minHeight: 44,
    padding: space.xs,
    borderRadius: radius.sm,
    backgroundColor: colors.mintWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeLate: { backgroundColor: colors.amberWash },
  paidUnder: { alignSelf: 'flex-start', marginTop: space.xs },
  paid: {
    minHeight: sizes.touchTarget - 8,
    minWidth: 56,
    paddingHorizontal: space.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.evergreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paidPressed: { backgroundColor: colors.mintWash },
});
