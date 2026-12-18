import { differenceInCalendarDays, format } from 'date-fns';
import { router } from 'expo-router';
import { Check, Wallet } from 'lucide-react-native';
import { useState } from 'react';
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
import { FREQUENCY_LABELS } from '@/features/bills/logic';
import { dateBadge } from '@/features/home/logic';
import { useAllCategories, useEntriesInMonth, useRecurring } from '@/lib/firebase';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { pageOf } from '@/lib/hooks/usePaged';
import { useToday } from '@/lib/hooks/useToday';
import { addMonthsToKey, formatMoney, monthOfDateKey, parseDateKey } from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import type { DateKey, Entry, RecurringItem } from '@/types';

import { incomeTotals, otherIncome, paychecksForMonth, type PaycheckLine } from './logic';
import { PaydaySheet } from './PaydayPrompt';

const dayLabel = (date: DateKey) => format(parseDateKey(date), 'EEE, MMM d');

/**
 * Paychecks (Josue's request): for the month picked, each paycheck's paydays, what came in, what's
 * coming, and any payday not logged yet (with "Log it"). Couples and families see everyone's
 * paychecks, each named after its person ("Kerene's paycheck").
 */
export function PaychecksScreen() {
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const uid = session?.user.uid ?? '';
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

  if (!session) return null;
  const members = session.household.members;
  const items = recurring ?? [];
  const summaries = paychecksForMonth(items, entries ?? [], month, today);
  const others = otherIncome(items, entries ?? [], month);
  const totals = incomeTotals(summaries, others);
  const loading = recurring === undefined || entries === undefined;
  const nameOf = (entry: Entry) => members[entry.memberId]?.name ?? 'Someone';

  return (
    <Screen>
      <NavHeader
        title="Paychecks"
        left={{ label: 'Back', onPress: () => goBack('/profile') }}
        right={{
          label: 'Add',
          onPress: () => router.push({ pathname: '/bills/new', params: { kind: 'income' } }),
        }}
      />
      <MonthField
        label="Month"
        value={month}
        onChange={setMonth}
        min={addMonthsToKey(thisMonth, -24)}
        max={addMonthsToKey(thisMonth, 3)}
      />

      <Card tone="green" style={styles.hero}>
        <AppText variant="caption" color="onGreenMuted">
          Total in {format(parseDateKey(`${month}-01`), 'MMMM')}
        </AppText>
        <Money cents={totals.totalCents} whole variant="display" color="white" />
        <View style={large ? styles.statsStacked : styles.stats}>
          <Stat label="Paychecks" cents={totals.paychecksCents} large={large} />
          <Stat label="Other income" cents={totals.otherCents} large={large} />
        </View>
      </Card>

      {totals.missed > 0 ? (
        <Card style={styles.warning}>
          <AppText color="amberInk" accessibilityLiveRegion="polite">
            {totals.missed === 1
              ? '1 payday has passed without a paycheck logged. If it came in, tap “Enter”.'
              : `${totals.missed} paydays have passed without a paycheck logged. If they came in, tap “Enter”.`}
          </AppText>
        </Card>
      ) : null}

      {loading ? <Loading /> : null}
      {!loading && summaries.length === 0 ? (
        <Card>
          <EmptyState
            icon={
              <Wallet size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
            }
            title="No paychecks yet"
            body="Add each paycheck that repeats, for you and anyone you share the budget with, and we’ll remind you on payday."
            actionLabel="Add a paycheck"
            onAction={() => router.push({ pathname: '/bills/new', params: { kind: 'income' } })}
          />
        </Card>
      ) : null}

      {!loading
        ? summaries.map(({ item, lines, last, next }) => (
            <View key={item.id} style={styles.section}>
              <Pressable
                accessibilityRole="button"
                accessibilityHint="Change or stop this paycheck"
                onPress={() => router.push({ pathname: '/bills/[id]', params: { id: item.id } })}
                style={({ pressed }) => [styles.header, pressed && styles.pressedText]}
              >
                <AppText variant="h2" accessibilityRole="header">
                  {item.name}
                </AppText>
                <AppText variant="caption" color="inkMuted">
                  {FREQUENCY_LABELS[item.frequency]}
                </AppText>
              </Pressable>
              <Card flush>
                <View style={styles.facts}>
                  <Fact
                    label="Last"
                    value={
                      last
                        ? `${dayLabel(last.date)} · ${formatMoney(last.amountCents ?? 0)}`
                        : 'None received this month'
                    }
                  />
                  <Fact
                    label="Next"
                    value={
                      next
                        ? `${dayLabel(next.date)}${next.inMonth ? '' : ' (next month)'}`
                        : 'Log the one that’s waiting first'
                    }
                  />
                </View>
                {lines.length === 0 ? (
                  <View style={[styles.row, styles.divider]}>
                    <AppText color="inkMuted">No payday this month.</AppText>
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
          ))
        : null}

      {!loading && others.length > 0 ? (
        <View style={styles.section}>
          <AppText variant="h2" accessibilityRole="header">
            Other money in
          </AppText>
          <Card flush>
            {pageOf(others, otherPages).map((entry, index) => (
              <View key={entry.id} style={[styles.row, index > 0 && styles.divider]}>
                <Badge date={entry.date} tone="received" />
                <View style={styles.flex}>
                  <AppText variant="bodyStrong">
                    {entry.note ||
                      categories?.find((c) => c.id === entry.categoryId)?.name ||
                      'Income'}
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
      ) : null}

      <PaydaySheet
        householdId={hid}
        uid={uid}
        item={logging}
        today={today}
        onDone={() => setLogging(undefined)}
      />
    </Screen>
  );
}

/** A number under the total, white on green like Home's money card. */
function Stat({ label, cents, large }: { label: string; cents: number; large: boolean }) {
  return (
    <View style={large ? styles.statRow : styles.stat}>
      <AppText variant="small" color="onGreenMuted">
        {label}
      </AppText>
      <Money cents={cents} whole color="white" variant="bodyStrong" />
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <AppText variant="label" color="inkMuted" style={styles.factLabel}>
        {label}
      </AppText>
      <AppText variant="bodyStrong" style={styles.flex}>
        {value}
      </AppText>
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
  return days === 1 ? 'Payday tomorrow' : `Payday in ${days} days`;
}

const STATUS: Record<PaycheckLine['state'], string> = {
  received: 'Received',
  missed: 'Not logged yet',
  today: 'Payday today',
  coming: 'Coming',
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
  const detail = received && showLoggedBy && loggedBy ? ` · logged by ${loggedBy}` : '';
  const action = line.canEnter ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Enter ${name} for ${dayLabel(line.date)}`}
      onPress={onLog}
      hitSlop={6}
      style={({ pressed }) => [styles.logButton, pressed && styles.pressed]}
    >
      <AppText variant="label" color="evergreen">
        Enter
      </AppText>
    </Pressable>
  ) : line.amountCents !== null ? (
    <Money cents={line.amountCents} variant="bodyStrong" />
  ) : null;
  const status =
    line.state === 'coming' && line.canEnter ? soonLabel(line.date, today) : STATUS[line.state];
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
  stats: { flexDirection: 'row', marginTop: space.xs },
  statsStacked: { marginTop: space.xs, gap: space.xs },
  stat: { flex: 1, gap: 2 },
  statRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  warning: { backgroundColor: colors.amberWash, borderColor: colors.amberWash },
  section: { gap: space.sm },
  header: { gap: 2 },
  pressedText: { opacity: 0.6 },
  facts: { padding: space.lg, gap: space.sm },
  fact: { flexDirection: 'row', gap: space.md, alignItems: 'baseline', flexWrap: 'wrap' },
  factLabel: { minWidth: 44 },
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
