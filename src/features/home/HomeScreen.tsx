import { router } from 'expo-router';
import {
  Banknote,
  Calculator,
  Flame,
  Plus,
  ShoppingBag,
  TrendingDown,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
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
import { useLargeText } from '@/lib/hooks/useLargeText';
import {
  reportWriteError,
  snoozeCheckin,
  useAccounts,
  useBalanceEntries,
  useCategories,
  useCheckins,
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
  monthOfDateKey,
  moneyLeft,
  spending,
  totalDebt,
} from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { liveStreak, loggedToday } from '@/lib/streak';
import { colors, radius, sizes, space } from '@/theme';
import type { Goal, RecurringItem } from '@/types';

import { BillHintCard } from '@/features/bills/BillHintCard';
import { PaidSheet } from '@/features/bills/PaidSheet';
import { AskCoachCard } from '@/features/coach/AskCoachCard';
import { ProNoticeCard } from '@/features/pro/ProNoticeCard';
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
  goalProgress,
  spentShare,
  type GoalProgress,
} from './logic';

export function greeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

/** How many bills Home lists before "the rest are in Bills". */
/** How many bills Home lists before "View more" (the Bills page has the rest). */
const MAX_BILLS = 5;
/** How many of today's entries Home lists before "View more" (All entries has the rest). */
const MAX_TODAY = 10;

/**
 * Mockup 11: Home. Reads the month summary doc (not every entry) for the green card,
 * so it stays fast as entries grow. Everything updates live, offline included.
 */
export function HomeScreen() {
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
  const checkins = useCheckins(hid);
  const snoozedUntil = useCheckinSnooze(session?.user.uid ?? '');
  const streak = useStreak(session?.user.uid ?? '');
  const large = useLargeText();
  // The bill whose Paid was tapped: its popup asks what was really paid.
  const [paying, setPaying] = useState<RecurringItem | null>(null);
  useGoalPlanBackfill(hid, goals, accounts, balanceEntries);
  useOrphanSavingsCleanup(hid);

  if (!session) return null;
  // Wait for this month's numbers, so Home never flashes "$0 left" or "Nothing spent".
  if (summary === undefined || todays === undefined) return <LoadingScreen />;
  const uid = session.user.uid;
  const totals = summary ?? emptySummary();
  const left = moneyLeft(totals);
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
    shouldOfferCheckin(today, checkins, months, snoozedUntil);

  const win =
    debtPlan && accounts && balanceEntries && recurring
      ? nextWin(debtPlan, accounts, balanceEntries, recurring, month)
      : null;

  const streakDays = streak ? liveStreak(streak, today) : 0;
  const doneToday = loggedToday(streak, today);

  return (
    <Screen startOnTop edges={['top']} contentStyle={styles.content}>
      <View style={styles.headerRow}>
        <View style={styles.flex}>
          <AppText variant="caption" color="inkMuted">
            {greeting(new Date().getHours())}, {session.profile.name}
          </AppText>
          <AppText variant="h2" accessibilityRole="header">
            {formatMonth(month, 'MMMM')}
          </AppText>
        </View>
        {streakDays >= 2 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${streakDays}-day streak`}
            accessibilityHint="Opens your wins"
            onPress={() => router.push('/wins')}
            style={styles.streakChip}
          >
            <Flame size={14} color={colors.amberInk} strokeWidth={sizes.iconStroke} />
            <AppText variant="label" color="amberInk">
              {streakDays}-day streak
            </AppText>
          </Pressable>
        ) : null}
      </View>

      <Card tone="green" style={styles.hero}>
        <AppText variant="caption" color="onGreenMuted">
          Money left this month
        </AppText>
        <Money cents={left} variant="display" color={left >= 0 ? 'white' : 'overRed'} />
        <ProgressBar
          value={spentShare(totals.incomeCents, spent + totals.savedCents)}
          tone="harvest"
          onGreen
          accessibilityLabel="How much of this month’s income is used"
        />
        <View style={large ? styles.statsStacked : styles.stats}>
          <Stat label="Spent" cents={spent} />
          <Stat label="Saved" cents={totals.savedCents} />
          {hasDebts ? (
            <Stat label="Debt left" cents={debtLeft} />
          ) : (
            <Stat label="Debt paid" cents={totals.debtPaidCents} />
          )}
        </View>
      </Card>

      <ProNoticeCard />
      <AskCoachCard />
      {months ? <YearReviewCard months={months} /> : null}

      <View style={styles.section}>
        <AppText variant="h2" accessibilityRole="header">
          Plan ahead
        </AppText>
        <View style={styles.tools}>
          <PlanTool
            label="Big purchase"
            hint="Check if you can afford something big, and make a plan to save for it"
            icon={ShoppingBag}
            onPress={() => router.push('/purchase/new')}
          />
          <PlanTool
            label="Debt payoff plan"
            hint="Compare snowball and avalanche, and see which debt to pay off first"
            icon={TrendingDown}
            onPress={() => router.push('/debt-plan/compare')}
          />
          <PlanTool
            label="Loan calculator"
            hint="Work out the monthly payment for a car, home or other loan"
            icon={Calculator}
            onPress={() => router.push('/loan-calculator')}
          />
          <PlanTool
            label="Pay calculator"
            hint="See what your pay works out to per hour, week, paycheck, month and year"
            icon={Banknote}
            onPress={() => router.push('/pay')}
          />
        </View>
        {win ? <NextWinCard win={win} /> : null}
      </View>

      {offerCheckin ? (
        <CheckinCard
          month={checkinMonth(today)}
          today={today}
          onLater={() =>
            snoozeCheckin(uid, snoozeUntil(today)).catch(reportWriteError('snoozeCheckin'))
          }
        />
      ) : null}

      <BillHintCard hid={hid} uid={uid} today={today} />
      <PaidSheet hid={hid} uid={uid} today={today} item={paying} onClose={() => setPaying(null)} />

      {bills.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title="Bills coming up" onSeeAll={() => router.push('/bills')} />
          {bills.map((bill) => (
            <BillRow key={bill.id} bill={bill} today={today} onPaid={() => setPaying(bill)} />
          ))}
          {dueBills.length > MAX_BILLS ? (
            <Button
              variant="text"
              label={`View more (${dueBills.length - MAX_BILLS} more bills)`}
              accessibilityHint="Opens Bills"
              onPress={() => router.push('/bills')}
            />
          ) : null}
        </View>
      ) : null}

      {(goals ?? []).length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title="Goals" onSeeAll={() => router.push('/goals')} />
          {(goals ?? []).map((goal) => (
            <GoalCard
              key={goal.id}
              goal={goal}
              progress={goalProgress(goal, accounts ?? [], balanceEntries ?? [])}
            />
          ))}
        </View>
      ) : null}

      {nothingYet ? (
        <Card>
          <EmptyState
            icon={
              <Plus size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
            }
            title="Your month starts here"
            body="Tap + to log your first expense. It takes 5 seconds."
            actionLabel="Log an expense"
            onAction={() => router.push('/add')}
          />
        </Card>
      ) : (
        <View style={styles.section}>
          <SectionHeader
            title="Today"
            seeAllLabel="See all entries"
            onSeeAll={() => router.push('/entries')}
          />
          {(todays ?? []).length === 0 ? (
            <Card style={styles.emptyToday}>
              <AppText color="inkMuted">
                {doneToday
                  ? 'Nothing spent today. Your streak is safe.'
                  : 'Nothing logged today yet. Tap + to add.'}
              </AppText>
              {doneToday ? null : (
                <Button
                  variant="secondary"
                  label="Nothing spent today"
                  accessibilityHint="Keeps your streak going on a day with nothing to log"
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
                    label={`View more (${(todays ?? []).length - MAX_TODAY} more today)`}
                    accessibilityHint="Opens all entries"
                    onPress={() => router.push('/entries')}
                  />
                </View>
              ) : null}
            </Card>
          )}
        </View>
      )}
    </Screen>
  );
}

/** Near the end of a month (and early in the next): look back and plan the next one. */
function CheckinCard({
  month,
  today,
  onLater,
}: {
  month: string;
  today: string;
  onLater: () => void;
}) {
  const name = formatMonth(month, 'MMMM');
  const finished = month < today.slice(0, 7);
  return (
    <Card tone="mint" style={styles.checkin}>
      <AppText variant="h2" accessibilityRole="header">
        {name} is {finished ? 'done' : 'almost done'}
      </AppText>
      <AppText color="inkMuted">
        See how it went and plan {formatMonth(addMonthsToKey(month, 1), 'MMMM')}. It takes 2
        minutes.
      </AppText>
      <Button
        label="Start check-in"
        onPress={() => router.push({ pathname: '/checkin/recap', params: { month } })}
      />
      <Button
        variant="text"
        label="Later"
        accessibilityHint="Hides this for 2 days"
        onPress={onLater}
      />
    </Card>
  );
}

/** A "Plan ahead" tool: icon and name in a small card. New tools go in this row. */
function PlanTool({
  label,
  hint,
  icon: Icon,
  onPress,
}: {
  label: string;
  hint: string;
  icon: LucideIcon;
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
        <Icon size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
        <AppText variant="label">{label}</AppText>
      </Card>
    </Pressable>
  );
}

/** "Next win: Percy paid off", with a months countdown. Opens the payoff order. */
function NextWinCard({ win }: { win: NextWin }) {
  const away = win.monthsAway === 1 ? '1 month' : `${win.monthsAway} months`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Next win: ${win.name} paid off in ${away}. ${win.detail}`}
      accessibilityHint="Opens your payoff plan"
      onPress={() => router.push('/debt-plan')}
      style={({ pressed }) => pressed && styles.goalPressed}
    >
      <Card style={styles.billRow}>
        <View style={styles.badge}>
          <AppText variant="bodyStrong" color="evergreen" maxFontSizeMultiplier={1.3}>
            {win.monthsAway}
          </AppText>
          <AppText variant="small" color="evergreen" maxFontSizeMultiplier={1.3}>
            mo
          </AppText>
        </View>
        <View style={styles.flex}>
          <AppText variant="bodyStrong">Next win: {win.name} paid off</AppText>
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
  seeAllLabel,
  onSeeAll,
}: {
  title: string;
  seeAllLabel?: string;
  onSeeAll: () => void;
}) {
  return (
    <View style={styles.sectionHeader}>
      <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
        {title}
      </AppText>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={seeAllLabel ?? `See all ${title.toLowerCase()}`}
        onPress={onSeeAll}
        hitSlop={10}
      >
        <AppText variant="label" color="evergreen">
          See all
        </AppText>
      </Pressable>
    </View>
  );
}

function GoalCard({ goal, progress }: { goal: Goal; progress: GoalProgress }) {
  const large = useLargeText();
  const verb = goal.type === 'pay_off' ? 'paid' : 'saved';
  const label = `${goal.name}: ${formatMoney(progress.doneCents, { whole: true })} ${verb} of ${formatMoney(progress.targetCents, { whole: true })}`;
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
      accessibilityLabel={label}
      accessibilityHint={goal.type === 'save' ? 'Put money toward this goal' : 'Shows this debt'}
      onPress={open}
      style={({ pressed }) => pressed && styles.goalPressed}
    >
      <Card tone="mint" style={styles.goal}>
        <View style={large ? styles.goalTopStacked : styles.goalTop}>
          <AppText variant="bodyStrong" style={styles.flex} numberOfLines={large ? undefined : 1}>
            {goal.name}
          </AppText>
          <AppText variant="label">
            {formatMoney(progress.doneCents, { whole: true })}
            <AppText variant="caption" color="inkMuted">
              {' '}
              of {formatMoney(progress.targetCents, { whole: true })}
            </AppText>
          </AppText>
        </View>
        <ProgressBar value={progress.share} tone="evergreen" />
        <AppText variant="caption" color="inkMuted">
          {progress.share >= 1 ? 'Goal reached!' : `By ${formatMonth(goal.targetDate, 'MMM yyyy')}`}
        </AppText>
      </Card>
    </Pressable>
  );
}

function Stat({ label, cents }: { label: string; cents: number }) {
  // With large text the three numbers stack, each on its own line.
  const large = useLargeText();
  return (
    <View style={large ? styles.statRow : styles.stat}>
      <AppText variant="small" color="onGreenMuted">
        {label}
      </AppText>
      <Money cents={cents} whole color="white" variant="bodyStrong" />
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
  const kind = bill.template.type === 'debt_payment' ? 'Debt payment' : null;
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
      </View>
      {large ? null : <Money cents={bill.template.amountCents} variant="bodyStrong" />}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Mark ${bill.name} paid`}
        onPress={onPaid}
        hitSlop={6}
        style={({ pressed }) => [styles.paid, pressed && styles.paidPressed]}
      >
        <AppText variant="label" color="evergreen">
          Paid
        </AppText>
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  // Room at the bottom so the + button never covers the last row.
  content: { paddingBottom: sizes.fab + space.xxl },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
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
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  // Two a row (a 2 x 2 grid with four tools).
  toolWrap: { flexGrow: 1, flexBasis: '45%' },
  tool: { gap: space.sm, minHeight: 88 },
  toolWrapWide: { flexBasis: '100%' },
  toolWide: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  goalPressed: { opacity: 0.8 },
  goal: { gap: space.sm },
  goalTop: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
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
