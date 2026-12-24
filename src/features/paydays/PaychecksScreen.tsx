import { differenceInCalendarDays } from 'date-fns';
import { router, useFocusEffect } from 'expo-router';
import {
  Briefcase,
  CalendarClock,
  Check,
  CircleCheck,
  Gift,
  type LucideIcon,
  Pencil,
  TriangleAlert,
  Wallet,
} from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  Card,
  EmptyState,
  Loading,
  Money,
  MonthField,
  NavHeader,
  Screen,
  ViewMore,
} from '@/components';
import { HistoryGateCard, useHistoryLimits } from '@/features/pro';
import { firstOpenMonth, historyGate } from '@/lib/plans';
import { frequencyLabel } from '@/features/bills/logic';
import { dateBadge } from '@/features/home/logic';
import { useAllCategories, useEntriesInMonth, useRecurring } from '@/lib/firebase';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { pageOf } from '@/lib/hooks/usePaged';
import { useToday } from '@/lib/hooks/useToday';
import {
  addMonthsToKey,
  formatDate,
  formatMoney,
  monthInText,
  monthOfDateKey,
  parseDateKey,
} from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { categoryColors, colors, radius, sizes, space } from '@/theme';
import { CountUpMoney } from '@/features/home/CountUpMoney';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import type { DateKey, Entry, RecurringItem } from '@/types';

import { incomeTotals, otherIncome, paychecksForMonth, type PaycheckLine } from './logic';
import { PaydaySheet } from './PaydayPrompt';
import { t, useT, type TextKey } from '@/lib/i18n';

const dayLabel = (date: DateKey) => formatDate(parseDateKey(date), t('dates.weekdayDay'));

type Tint = keyof typeof categoryColors;

/** A small round colored icon (decorative). */
function RoundIcon({ icon: Icon, tint }: { icon: LucideIcon; tint: Tint }) {
  const color = categoryColors[tint];
  return (
    <View
      style={[styles.roundIcon, { backgroundColor: color.bg }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Icon size={sizes.iconSmall} color={color.fg} strokeWidth={sizes.iconStroke} />
    </View>
  );
}

/**
 * Paychecks (Josue's request): for the month picked, each paycheck's paydays, what came in, what's
 * coming, and any payday not logged yet (with "Log it"). Couples and families see everyone's
 * paychecks, each named after its person ("Kerene's paycheck").
 */
export function PaychecksScreen() {
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const uid = session?.user.uid ?? '';
  useT();
  const today = useToday();
  const thisMonth = monthOfDateKey(today);
  const [month, setMonth] = useState(thisMonth);
  const recurring = useRecurring(hid);
  const entries = useEntriesInMonth(hid, month);
  const categories = useAllCategories(hid);
  const [logging, setLogging] = useState<RecurringItem | undefined>(undefined);
  // "Other money in" shows 10 at a time.
  const [otherPages, setOtherPages] = useState(1);
  const large = useLargeText();
  const limits = useHistoryLimits();
  // The total counts up from $0 each time the page comes into view (and when the month changes).
  const [visits, setVisits] = useState(0);
  useFocusEffect(useCallback(() => setVisits((n) => n + 1), []));

  if (!session) return null;
  const gate = limits ? historyGate(month, limits) : null;
  const members = session.household.members;
  const items = recurring ?? [];
  const summaries = paychecksForMonth(items, entries ?? [], month, today);
  const others = otherIncome(items, entries ?? [], month);
  const totals = incomeTotals(summaries, others);
  const loading = recurring === undefined || entries === undefined;
  const nameOf = (entry: Entry) => members[entry.memberId]?.name ?? t('paychecks.someone');

  return (
    <Screen backdrop={<WashBackdrop color={colors.mintWash} />}>
      <NavHeader
        title={t('paychecks.title')}
        left={{ label: t('common.back'), onPress: () => goBack('/profile') }}
        right={{
          label: t('common.add'),
          onPress: () => router.push({ pathname: '/bills/new', params: { kind: 'income' } }),
        }}
      />
      <MonthField
        label={t('paychecks.month')}
        value={month}
        onChange={setMonth}
        // One month before the first that can be opened, so the page explaining why shows.
        min={limits ? addMonthsToKey(firstOpenMonth(limits), -1) : thisMonth}
        max={addMonthsToKey(thisMonth, 3)}
      />

      {gate && limits ? (
        <HistoryGateCard gate={gate} limits={limits} onGoTo={setMonth} />
      ) : (
        <>
          <Rise order={0}>
            <Card tone="green" style={styles.hero}>
              <HeroGradient />
              <AppText variant="label" color="onGreenMuted">
                {t('paychecks.totalIn', { month: monthInText(month, 'MMMM') })}
              </AppText>
              <CountUpMoney
                key={`${visits}-${month}`}
                cents={totals.totalCents}
                whole
                variant="display"
                color="white"
              />
              {totals.totalCents > 0 ? (
                // Paychecks against other money in.
                <View
                  style={styles.bar}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  <View style={[styles.barPay, { flex: totals.paychecksCents }]} />
                  <View style={[styles.barOther, { flex: totals.otherCents }]} />
                </View>
              ) : null}
              <View style={large ? styles.statsStacked : styles.stats}>
                <Stat
                  label={t('paychecks.paychecks')}
                  cents={totals.paychecksCents}
                  large={large}
                  dot={styles.barPay}
                />
                <Stat
                  label={t('paychecks.otherIncome')}
                  cents={totals.otherCents}
                  large={large}
                  dot={styles.barOther}
                />
              </View>
            </Card>
          </Rise>

          {totals.missed > 0 ? (
            <Card style={styles.warning}>
              <View style={styles.warningRow}>
                <TriangleAlert
                  size={sizes.iconSmall}
                  color={colors.amberInk}
                  strokeWidth={sizes.iconStroke}
                />
                <AppText color="amberInk" accessibilityLiveRegion="polite" style={styles.flex}>
                  {t('paychecks.missed', { count: totals.missed })}
                </AppText>
              </View>
            </Card>
          ) : null}

          {loading ? <Loading /> : null}
          {!loading && summaries.length === 0 ? (
            <Card>
              <EmptyState
                icon={
                  <Wallet
                    size={sizes.icon}
                    color={colors.evergreen}
                    strokeWidth={sizes.iconStroke}
                  />
                }
                title={t('paychecks.emptyTitle')}
                body={t('paychecks.emptyBody')}
                actionLabel={t('paychecks.addPaycheck')}
                onAction={() => router.push({ pathname: '/bills/new', params: { kind: 'income' } })}
              />
            </Card>
          ) : null}

          {!loading
            ? summaries.map(({ item, lines, last, next }, index) => (
                <Rise key={item.id} order={index + 1}>
                  <View style={styles.section}>
                    {/* Edit: the amount, how often (weekly, every 2 weeks, monthly...) and next payday. */}
                    <View style={styles.headerRow}>
                      <RoundIcon icon={Briefcase} tint="green" />
                      <View style={styles.header}>
                        <AppText variant="h2" accessibilityRole="header">
                          {item.name}
                        </AppText>
                        <AppText variant="caption" color="inkMuted">
                          {frequencyLabel(item.frequency)}
                        </AppText>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('paychecks.editName', { name: item.name })}
                        accessibilityHint={t('paychecks.changeOrStop')}
                        onPress={() =>
                          router.push({ pathname: '/bills/[id]', params: { id: item.id } })
                        }
                        hitSlop={6}
                        style={({ pressed }) => [styles.editButton, pressed && styles.pressedText]}
                      >
                        <Pencil
                          size={sizes.iconSmall}
                          color={colors.evergreen}
                          strokeWidth={sizes.iconStroke}
                        />
                        <AppText variant="label" color="evergreen">
                          {t('paychecks.edit')}
                        </AppText>
                      </Pressable>
                    </View>
                    <Card flush>
                      <View style={large ? styles.factsStacked : styles.facts}>
                        <Fact
                          icon={CircleCheck}
                          tone="mint"
                          label={t('paychecks.last')}
                          value={last ? dayLabel(last.date) : t('paychecks.noneReceived')}
                          cents={last ? (last.amountCents ?? 0) : undefined}
                        />
                        <Fact
                          icon={CalendarClock}
                          tone="track"
                          label={t('paychecks.next')}
                          value={
                            next
                              ? next.inMonth
                                ? dayLabel(next.date)
                                : t('paychecks.nextMonth', { date: dayLabel(next.date) })
                              : t('paychecks.logWaiting')
                          }
                        />
                      </View>
                      {lines.length === 0 ? (
                        <View style={[styles.row, styles.divider]}>
                          <AppText color="inkMuted">{t('paychecks.noPayday')}</AppText>
                        </View>
                      ) : (
                        lines.map((line) => (
                          <PaydayRow
                            key={`${line.date}-${line.entry?.id ?? line.state}`}
                            line={line}
                            today={today}
                            name={item.name}
                            loggedBy={line.entry ? nameOf(line.entry) : null}
                            showLoggedBy={session.household.memberIds.length > 1}
                            onLog={() => setLogging(item)}
                          />
                        ))
                      )}
                    </Card>
                  </View>
                </Rise>
              ))
            : null}

          {!loading && others.length > 0 ? (
            <Rise order={summaries.length + 1}>
              <View style={styles.section}>
                <View style={styles.headerRow}>
                  <RoundIcon icon={Gift} tint="pink" />
                  <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
                    {t('paychecks.otherMoney')}
                  </AppText>
                </View>
                <Card flush>
                  {pageOf(others, otherPages).map((entry, index) => (
                    <View key={entry.id} style={[styles.row, index > 0 && styles.divider]}>
                      <Badge date={entry.date} tone="received" />
                      <View style={styles.flex}>
                        <AppText variant="bodyStrong">
                          {entry.note ||
                            categories?.find((c) => c.id === entry.categoryId)?.name ||
                            t('paychecks.income')}
                        </AppText>
                        <AppText variant="caption" color="inkMuted">
                          {dayLabel(entry.date)}
                          {session.household.memberIds.length > 1 ? ` · ${nameOf(entry)}` : ''}
                        </AppText>
                      </View>
                      <Money cents={entry.amountCents} variant="bodyStrong" />
                    </View>
                  ))}
                  <ViewMore
                    hidden={others.length - pageOf(others, otherPages).length}
                    onPress={() => setOtherPages(otherPages + 1)}
                  />
                </Card>
              </View>
            </Rise>
          ) : null}

          <PaydaySheet
            householdId={hid}
            uid={uid}
            item={logging}
            today={today}
            onDone={() => setLogging(undefined)}
          />
        </>
      )}
    </Screen>
  );
}

/** A number under the total, white on green like Home's money card. */
function Stat({
  label,
  cents,
  large,
  dot,
}: {
  label: string;
  cents: number;
  large: boolean;
  /** The color of its part of the bar. */
  dot: { backgroundColor: string };
}) {
  return (
    <View style={large ? styles.statRow : styles.stat}>
      <View style={styles.statLabel}>
        <View style={[styles.dot, dot]} />
        <AppText variant="small" color="onGreenMuted">
          {label}
        </AppText>
      </View>
      <Money cents={cents} whole color="white" variant="bodyStrong" />
    </View>
  );
}

/** Last or Next payday, as a small tile with an icon. */
function Fact({
  icon: Icon,
  tone,
  label,
  value,
  cents,
}: {
  icon: LucideIcon;
  tone: 'mint' | 'track';
  label: string;
  value: string;
  /** Last payday: what came in, on its own line. */
  cents?: number;
}) {
  return (
    <View style={[styles.fact, tone === 'mint' ? styles.factMint : styles.factTrack]}>
      <View style={styles.factTop}>
        <Icon
          size={14}
          color={tone === 'mint' ? colors.evergreen : colors.inkMuted}
          strokeWidth={sizes.iconStroke}
        />
        <AppText variant="label" color={tone === 'mint' ? 'evergreen' : 'inkMuted'}>
          {label}
        </AppText>
      </View>
      <AppText variant="bodyStrong">{value}</AppText>
      {cents !== undefined ? <Money cents={cents} variant="bodyStrong" color="evergreen" /> : null}
    </View>
  );
}

type Tone = 'received' | 'due' | 'later';

function Badge({ date, tone }: { date: DateKey; tone: Tone }) {
  const badge = dateBadge(date);
  const color = tone === 'received' ? 'evergreen' : tone === 'due' ? 'amberInk' : 'inkMuted';
  return (
    <View
      style={[styles.badge, styles[tone]]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <AppText variant="small" color={color} maxFontSizeMultiplier={1.3}>
        {badge.month}
      </AppText>
      <AppText variant="bodyStrong" color={color} maxFontSizeMultiplier={1.3}>
        {badge.day.padStart(2, '0')}
      </AppText>
    </View>
  );
}

/** A payday "Enter" already opened for: "Payday tomorrow" / "Payday in 2 days". */
function soonLabel(date: DateKey, today: DateKey): string {
  const days = differenceInCalendarDays(parseDateKey(date), parseDateKey(today));
  return t('paychecks.paydayIn', { count: days });
}

const STATUS: Record<PaycheckLine['state'], TextKey> = {
  received: 'paychecks.received',
  missed: 'paychecks.notLogged',
  today: 'paychecks.today',
  coming: 'paychecks.coming',
};

function PaydayRow({
  line,
  today,
  name,
  loggedBy,
  showLoggedBy,
  onLog,
}: {
  line: PaycheckLine;
  today: DateKey;
  name: string;
  loggedBy: string | null;
  showLoggedBy: boolean;
  onLog: () => void;
}) {
  const large = useLargeText();
  const received = line.state === 'received';
  const tone: Tone = received
    ? 'received'
    : line.state === 'missed' || line.state === 'today'
      ? 'due'
      : 'later';
  const detail =
    received && showLoggedBy && loggedBy ? t('paychecks.loggedBy', { name: loggedBy }) : '';
  const action = line.canEnter ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('paychecks.enterFor', { name, date: dayLabel(line.date) })}
      onPress={onLog}
      hitSlop={6}
      style={({ pressed }) => [styles.logButton, pressed && styles.pressed]}
    >
      <AppText variant="label" color="evergreen">
        {t('paychecks.enter')}
      </AppText>
    </Pressable>
  ) : line.amountCents !== null ? (
    <Money cents={line.amountCents} variant="bodyStrong" />
  ) : null;
  const status =
    line.state === 'coming' && line.canEnter ? soonLabel(line.date, today) : t(STATUS[line.state]);
  return (
    <View
      style={[styles.row, styles.divider]}
      accessible={!line.canEnter}
      accessibilityLabel={
        line.canEnter
          ? undefined
          : `${dayLabel(line.date)}, ${status}${detail}${line.amountCents !== null ? `, ${formatMoney(line.amountCents)}` : ''}`
      }
    >
      <Badge date={line.date} tone={tone} />
      <View style={styles.flex}>
        <View style={styles.status}>
          {received ? (
            <Check size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
          ) : null}
          <AppText
            variant="bodyStrong"
            color={line.state === 'missed' ? 'amberInk' : received ? 'evergreen' : 'ink'}
          >
            {status}
          </AppText>
        </View>
        <AppText variant="caption" color="inkMuted">
          {dayLabel(line.date)}
          {detail}
        </AppText>
        {large ? action : null}
      </View>
      {large ? null : action}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { gap: space.sm },
  bar: {
    flexDirection: 'row',
    height: 8,
    gap: 2,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  barPay: { backgroundColor: colors.harvest },
  barOther: { backgroundColor: colors.mintWash },
  statLabel: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  dot: { width: 8, height: 8, borderRadius: 4 },
  roundIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  warningRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  stats: { flexDirection: 'row', marginTop: space.xs },
  statsStacked: { marginTop: space.xs, gap: space.xs },
  stat: { flex: 1, gap: 2 },
  statRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  warning: { backgroundColor: colors.amberWash, borderColor: colors.amberWash },
  section: { gap: space.sm },
  headerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  header: { gap: 2, flex: 1 },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: sizes.touchTarget,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.evergreen,
    backgroundColor: colors.card,
  },
  pressedText: { opacity: 0.6 },
  facts: { flexDirection: 'row', padding: space.md, gap: space.sm },
  factsStacked: { padding: space.md, gap: space.sm },
  fact: { flex: 1, gap: 2, padding: space.md, borderRadius: radius.md },
  factMint: { backgroundColor: colors.mintWash },
  factTrack: { backgroundColor: colors.linen },
  factTop: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 64,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
  pressed: { backgroundColor: colors.mintWash },
  flex: { flex: 1 },
  status: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  badge: {
    minWidth: 48,
    minHeight: 48,
    padding: space.xs,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  received: { backgroundColor: colors.mintWash },
  due: { backgroundColor: colors.amberWash },
  later: { backgroundColor: colors.track },
  logButton: {
    minHeight: sizes.touchTarget,
    paddingHorizontal: space.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.evergreen,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
});
