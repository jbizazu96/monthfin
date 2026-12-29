import { addDays } from 'date-fns';
import { router, useFocusEffect } from 'expo-router';
import {
  Banknote,
  CalendarClock,
  CalendarDays,
  Check,
  Lightbulb,
  Plus,
  Sprout,
} from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Loading, Money, OptionField } from '@/components';
import { EntryRow, entryNames } from '@/features/entries/EntryRow';
import { CountUpMoney } from '@/features/home/CountUpMoney';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { CoachChips } from '@/features/coach/CoachChips';
import { shortMoney } from '@/features/coach/logic';
import { openCoach } from '@/features/coach/openCoach';
import { useAccounts, useEntriesInMonth, useRecurring } from '@/lib/firebase';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { useLanguage, useT } from '@/lib/i18n';
import {
  emptySummary,
  formatDate,
  addMonthsToKey,
  formatMoney,
  income,
  monthInText,
  moneyAvailable,
  parseDateKey,
  spending,
  toDateKey,
} from '@/lib/money';
import { colors, radius, sizes, space } from '@/theme';
import type { Category, DateKey, MonthKey, MonthSummary } from '@/types';

import {
  billsStillDue,
  calendarWeeks,
  dayByCategory,
  dayQuestions,
  noSpendCount,
  spendingPattern,
  startDay,
  type CalendarDay,
} from './calendar';
import { CardTitle } from './CardTitle';
import { SpendingDonut } from './SpendingDonut';

const ALL = 'all';

/**
 * Activity's Calendar view (Josue's request): the month as a calendar. Past days show money in
 * and out, a green dot marks days with nothing spent, and days ahead show bills due and paydays.
 * Tap a day to see its entries under the calendar (read only, like the rest of Activity).
 */
export function CalendarView({
  hid,
  month,
  summary,
  categories,
  members,
  startDate,
  firstOpen,
}: {
  hid: string;
  month: MonthKey;
  summary: MonthSummary | undefined;
  categories: Category[];
  members: Record<string, { name: string }>;
  startDate: DateKey | null;
  /** The oldest month this person can open (MonthFin Essential: the last 12). */
  firstOpen: MonthKey;
}) {
  const t = useT();
  const large = useLargeText();
  const language = useLanguage();
  const entries = useEntriesInMonth(hid, month);
  // The two months before, for the no-spend comparison and the spending pattern (never a closed month).
  const before = addMonthsToKey(month, -1);
  const twoBefore = addMonthsToKey(month, -2);
  const beforeEntries = useEntriesInMonth(before >= firstOpen ? hid : '', before);
  const twoBeforeEntries = useEntriesInMonth(twoBefore >= firstOpen ? hid : '', twoBefore);
  const [category, setCategory] = useState<string>(ALL);
  const recurring = useRecurring(hid);
  const accounts = useAccounts(hid);
  const today = toDateKey(new Date());
  const [picked, setPicked] = useState<{ month: MonthKey; date: DateKey } | null>(null);
  // The green card counts up again each time Activity comes into view.
  const [visits, setVisits] = useState(0);
  useFocusEffect(useCallback(() => setVisits((n) => n + 1), []));

  if (!entries || !recurring || !accounts || !beforeEntries || !twoBeforeEntries)
    return <Loading />;
  // Weeks start on Sunday in the US and on Monday in France.
  const weekStartsOn = language === 'fr' ? 1 : 0;
  const spendingCategories = categories.filter((c) => c.kind === 'expense');
  const filter = spendingCategories.find((c) => c.id === category);
  const weeks = calendarWeeks({
    month,
    entries,
    recurring,
    today,
    startDate,
    weekStartsOn,
    categoryId: filter?.id,
  });
  const isCurrent = today.startsWith(month);
  // Money left minus the bills still due (this month only; paychecks to come aren't counted).
  const due = isCurrent ? billsStillDue(recurring, entries, month, today) : 0;
  const noSpend = noSpendCount(weeks);
  const noSpendBefore =
    before >= firstOpen && startDate && startDate < `${month}-01`
      ? noSpendCount(
          calendarWeeks({
            month: before,
            entries: beforeEntries,
            recurring,
            today,
            startDate,
            weekStartsOn,
          }),
        )
      : null;
  // Up to the end of the month shown (today, in this month).
  const until = isCurrent ? today : `${addMonthsToKey(month, 1)}-01`;
  const pattern = spendingPattern([...entries, ...beforeEntries, ...twoBeforeEntries], until);
  // The weekday's name in the app's language ("Saturday", "samedi"): November 1, 2026 is a Sunday.
  const patternDay = pattern
    ? formatDate(addDays(parseDateKey('2026-11-01'), pattern.weekday), 'EEEE')
    : '';
  const letters = t('dates.weekdays').split(' ');
  const weekdays = [...letters.slice(weekStartsOn), ...letters.slice(0, weekStartsOn)];
  const selected = picked?.month === month ? picked.date : startDay(month, today, entries);
  const day = weeks.flat().find((d) => d.date === selected && d.inMonth);
  const totals = summary ?? emptySummary();
  const names = entryNames(categories, accounts, members);
  const dayEntries = day
    ? entries.filter((e) => e.date === day.date && (!filter || e.categoryId === filter.id))
    : [];

  return (
    <View style={styles.list}>
      <Rise order={0}>
        <Card tone="green" style={styles.hero}>
          <HeroGradient />
          {filter ? (
            <View style={[styles.line, large && styles.lineStacked]}>
              <AppText color="white" style={styles.flex}>
                {t('activity.calSpentOn', { name: filter.name, month: monthInText(month, 'MMMM') })}
              </AppText>
              <CountUpMoney
                key={`${month}-${category}-${visits}`}
                cents={totals.byCategory[filter.id] ?? 0}
                whole
                variant="money"
                color="white"
              />
            </View>
          ) : (
            <>
              {/* Two by two: income and spent, then saved and money left, so a month where more
                  went to savings than was left shows why money left is below zero. */}
              <View style={[styles.totals, large && styles.totalsStacked]}>
                <Total
                  label={t('activity.income')}
                  cents={income(totals)}
                  replay={`${month}-${category}-${visits}`}
                />
                <Total
                  label={t('activity.spent')}
                  cents={spending(totals)}
                  replay={`${month}-${category}-${visits}`}
                />
              </View>
              <View style={[styles.totals, large && styles.totalsStacked]}>
                <Total
                  label={t('activity.saved')}
                  cents={totals.savedCents}
                  replay={`${month}-${category}-${visits}`}
                />
                <Total
                  label={t('activity.calLeft')}
                  cents={moneyAvailable(totals)}
                  replay={`${month}-${category}-${visits}`}
                />
              </View>
              {totals.savedCents > 0 && moneyAvailable(totals) < 0 ? (
                <AppText variant="caption" color="onGreenMuted">
                  {t('activity.calSavedNote', {
                    amount: formatMoney(totals.savedCents, { whole: true }),
                  })}
                </AppText>
              ) : null}
              {due > 0 ? (
                <View style={[styles.heroLine, large && styles.lineStacked]}>
                  <View style={styles.flex}>
                    <AppText variant="bodyStrong" color="white">
                      {t('activity.calAfterBills')}
                    </AppText>
                    <AppText variant="caption" color="onGreenMuted">
                      {t('activity.calAfterBillsNote', {
                        amount: formatMoney(due, { whole: true }),
                      })}
                    </AppText>
                  </View>
                  <Money
                    cents={moneyAvailable(totals) - due}
                    whole
                    color={moneyAvailable(totals) - due < 0 ? 'overRed' : 'white'}
                  />
                </View>
              ) : null}
              {startDate && startDate <= `${month}-31` && (isCurrent || month < today) ? (
                <View style={[styles.heroLine, large && styles.lineStacked]}>
                  {large ? null : (
                    <View style={styles.sprout} importantForAccessibility="no-hide-descendants">
                      <Sprout
                        size={sizes.iconSmall}
                        color={colors.ink}
                        strokeWidth={sizes.iconStroke}
                      />
                    </View>
                  )}
                  <View style={styles.flex}>
                    <AppText variant="bodyStrong" color="white">
                      {t('activity.calNoSpendDays')}
                    </AppText>
                    {noSpendBefore !== null && noSpend > noSpendBefore ? (
                      <AppText variant="caption" color="harvest">
                        {t('activity.calNoSpendMore', {
                          month: monthInText(before, 'MMMM'),
                          count: noSpend - noSpendBefore,
                        })}
                      </AppText>
                    ) : null}
                  </View>
                  <AppText variant="money" color="white">
                    {noSpend}
                  </AppText>
                </View>
              ) : null}
            </>
          )}
        </Card>
      </Rise>
      <Rise order={1}>
        <OptionField<string>
          label={t('activity.calShow')}
          value={category}
          options={[
            { value: ALL, label: t('activity.calShowAll') },
            ...spendingCategories.map((c) => ({ value: c.id, label: c.name })),
          ]}
          onChange={setCategory}
        />
      </Rise>
      <Rise order={2}>
        <Card style={styles.calendar}>
          <View style={styles.week} importantForAccessibility="no-hide-descendants">
            {weekdays.map((letter, index) => (
              <AppText key={index} variant="label" color="inkMuted" style={styles.weekday}>
                {letter}
              </AppText>
            ))}
          </View>
          {weeks.map((week) => (
            <View key={week[0]!.date} style={styles.week}>
              {week.map((cell) => (
                <DayCell
                  key={cell.date}
                  day={cell}
                  today={cell.date === today}
                  selected={cell.date === selected}
                  large={large}
                  onPress={() => setPicked({ month, date: cell.date })}
                />
              ))}
            </View>
          ))}
          <View style={styles.legend} importantForAccessibility="no-hide-descendants">
            {large ? <Legend dot={styles.dotLogged} label={t('activity.calLogged')} /> : null}
            {filter ? null : <Legend dot={styles.dotNoSpend} label={t('activity.calNoSpend')} />}
            <Legend dot={styles.dotBill} label={t('activity.calBill')} />
            {filter ? null : <Legend dot={styles.dotPayday} label={t('activity.calPayday')} />}
            <View style={styles.legendItem}>
              <Check size={12} color={colors.evergreen} strokeWidth={3} />
              <AppText variant="caption" color="inkMuted">
                {t('activity.calPaid')}
              </AppText>
            </View>
          </View>
        </Card>
      </Rise>

      {pattern && !filter ? (
        <Rise order={3}>
          <Card tone="mint" style={styles.pattern}>
            <View style={styles.patternTop}>
              <View style={styles.bulb} importantForAccessibility="no-hide-descendants">
                <Lightbulb
                  size={sizes.iconSmall}
                  color={colors.ink}
                  strokeWidth={sizes.iconStroke}
                />
              </View>
              <AppText style={styles.flex}>
                {t('activity.calPattern', {
                  day: patternDay,
                  share: Math.round(pattern.share * 100),
                })}
              </AppText>
            </View>
            <Button
              variant="secondary"
              label={t('activity.calAskCoach')}
              onPress={() => openCoach(t('activity.calPatternQuestion', { day: patternDay }))}
            />
          </Card>
        </Rise>
      ) : null}

      {day ? (
        <Rise order={4}>
          <View style={styles.section}>
            <CardTitle
              icon={CalendarDays}
              tint="green"
              title={formatDate(parseDateKey(day.date), t('dates.weekdayDayLong'))}
            />
            {/* The day's spending by category, like the month's donut (hidden when nothing was spent). */}
            <SpendingDonut
              categories={categories}
              byCategory={dayByCategory(dayEntries, day.date)}
              title={t('activity.calDayDonut')}
            />
            {day.upcoming.length > 0 ? (
              <Card flush>
                {day.upcoming.map((u, index) => (
                  <View
                    key={`${u.item.id}-${index}`}
                    style={[styles.upcoming, index > 0 && styles.divider]}
                    accessible
                  >
                    <View
                      style={[styles.icon, u.kind === 'bill' ? styles.iconBill : styles.iconPayday]}
                    >
                      {u.kind === 'bill' ? (
                        <CalendarClock
                          size={sizes.iconSmall}
                          color={colors.amberInk}
                          strokeWidth={sizes.iconStroke}
                        />
                      ) : (
                        <Banknote
                          size={sizes.iconSmall}
                          color={colors.evergreen}
                          strokeWidth={sizes.iconStroke}
                        />
                      )}
                    </View>
                    <View style={styles.flex}>
                      <AppText variant="bodyStrong">{u.item.name}</AppText>
                      <AppText variant="caption" color="inkMuted">
                        {u.kind === 'bill' ? t('activity.calDue') : t('activity.calPayday')}
                      </AppText>
                    </View>
                    {u.amountCents !== null ? (
                      <AppText variant="bodyStrong">{formatMoney(u.amountCents)}</AppText>
                    ) : null}
                  </View>
                ))}
              </Card>
            ) : null}
            {dayEntries.length > 0 ? (
              <Card flush>
                {dayEntries.map((entry, index) => (
                  <EntryRow
                    key={entry.id}
                    entry={entry}
                    names={names}
                    divider={index > 0}
                    readOnly
                  />
                ))}
              </Card>
            ) : day.upcoming.length === 0 ? (
              <Card>
                <AppText color="inkMuted">
                  {day.noSpend
                    ? t('activity.calDayNoSpend')
                    : day.date > today
                      ? t('activity.calDayAhead')
                      : t('activity.calDayEmpty')}
                </AppText>
              </Card>
            ) : null}
            {day.date <= today ? (
              <Button
                variant="secondary"
                icon={
                  <Plus size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
                }
                label={t('activity.calLogDay')}
                onPress={() => router.push({ pathname: '/add', params: { date: day.date } })}
              />
            ) : null}
            <Button
              variant="text"
              label={t('home.seeAllEntries')}
              onPress={() => router.push({ pathname: '/entries', params: { month } })}
            />
          </View>
        </Rise>
      ) : null}
      {/* Ask Coach about the tapped day: the questions carry its facts (Coach has no daily dates). */}
      {entries.length > 0 && day ? (
        <CoachChips
          month={month}
          title={t('activity.askDayTitle', {
            date: formatDate(parseDateKey(day.date), t('dates.monthDay')),
          })}
          keepFirst
          questions={dayQuestions({
            day,
            dayEntries,
            categoryNames: Object.fromEntries(categories.map((c) => [c.id, c.name])),
            today,
            month,
          })}
        />
      ) : null}
    </View>
  );
}

function DayCell({
  day,
  today,
  selected,
  large,
  onPress,
}: {
  day: CalendarDay;
  today: boolean;
  selected: boolean;
  large: boolean;
  onPress: () => void;
}) {
  const t = useT();
  if (!day.inMonth) return <View style={styles.cell} />;
  const date = parseDateKey(day.date);
  const bills = day.upcoming.filter((u) => u.kind === 'bill').length;
  const paydays = day.upcoming.length - bills;
  // Screen readers hear the day and what happened on it.
  const parts = [formatDate(date, t('dates.dayLong'))];
  if (day.inCents > 0) parts.push(t('activity.calA11yIn', { amount: formatMoney(day.inCents) }));
  if (day.outCents > 0) parts.push(t('activity.calA11yOut', { amount: formatMoney(day.outCents) }));
  if (day.noSpend) parts.push(t('activity.calNoSpend'));
  if (bills > 0) parts.push(t('activity.calA11yBills', { count: bills }));
  if (paydays > 0) parts.push(t('activity.calPayday'));
  if (day.paidBills.length > 0)
    parts.push(t('activity.calA11yPaid', { names: day.paidBills.join(', ') }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={parts.join(', ')}
      onPress={onPress}
      style={({ pressed }) => [
        styles.cell,
        styles.day,
        selected && styles.selected,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.number, today && styles.today]}>
        <AppText variant="label" color={today ? 'card' : 'ink'}>
          {date.getDate()}
        </AppText>
      </View>
      {/* With large text, amounts don't fit seven to a row: dots only, details under the calendar. */}
      {!large && day.inCents > 0 ? (
        <AppText variant="small" color="evergreen" numberOfLines={1}>
          +{shortMoney(day.inCents)}
        </AppText>
      ) : null}
      {!large && day.outCents > 0 ? (
        <AppText variant="small" color="inkMuted" numberOfLines={1}>
          {shortMoney(day.outCents)}
        </AppText>
      ) : null}
      <View style={styles.dots}>
        {large && day.inCents + day.outCents > 0 ? (
          <View style={[styles.dot, styles.dotLogged]} />
        ) : null}
        {day.noSpend ? <View style={[styles.dot, styles.dotNoSpend]} /> : null}
        {bills > 0 ? <View style={[styles.dot, styles.dotBill]} /> : null}
        {paydays > 0 ? <View style={[styles.dot, styles.dotPayday]} /> : null}
        {day.paidBills.length > 0 ? (
          <Check size={10} color={colors.evergreen} strokeWidth={3} />
        ) : null}
      </View>
    </Pressable>
  );
}

function Legend({ dot, label }: { dot: object; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.dot, dot]} />
      <AppText variant="caption" color="inkMuted">
        {label}
      </AppText>
    </View>
  );
}

/** One of the small numbers on the green card; counts up with the big one (same `replay`). */
function Total({ label, cents, replay }: { label: string; cents: number; replay: string }) {
  return (
    <View style={styles.total}>
      <AppText variant="small" color="onGreenMuted">
        {label}
      </AppText>
      <CountUpMoney
        key={replay}
        cents={cents}
        whole
        color={cents < 0 ? 'overRed' : 'white'}
        variant="money"
      />
    </View>
  );
}

const DOT = 7;

const styles = StyleSheet.create({
  list: { gap: space.lg },
  section: { gap: space.md },
  calendar: { gap: space.xs, paddingHorizontal: space.sm },
  week: { flexDirection: 'row', gap: 2 },
  weekday: { flex: 1, textAlign: 'center', paddingVertical: space.xs },
  cell: { flex: 1, minHeight: 58 },
  day: {
    alignItems: 'center',
    paddingVertical: space.xs,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: 'transparent',
    gap: 1,
  },
  selected: { backgroundColor: colors.mintWash, borderColor: colors.evergreen },
  pressed: { opacity: 0.7 },
  // Grows with the phone's text size, so the day never gets cut.
  number: {
    minWidth: 26,
    minHeight: 26,
    paddingHorizontal: 2,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  today: { backgroundColor: colors.evergreen },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
  dotLogged: { backgroundColor: colors.inkMuted },
  dotNoSpend: { backgroundColor: colors.evergreen },
  dotBill: { borderWidth: 1.5, borderColor: colors.amberBar },
  dotPayday: { borderWidth: 1.5, borderColor: colors.evergreen },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.md,
    paddingTop: space.sm,
    paddingHorizontal: space.sm,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  hero: { gap: space.md },
  heroLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderTopWidth: 1,
    borderTopColor: colors.evergreen700,
    paddingTop: space.md,
  },
  sprout: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    backgroundColor: colors.harvest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bulb: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.harvest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  totals: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  lineStacked: { flexDirection: 'column', alignItems: 'flex-start' },
  pattern: { gap: space.md },
  patternTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  totalsStacked: { flexDirection: 'column' },
  total: { gap: 2, flex: 1 },
  upcoming: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBill: { backgroundColor: colors.amberWash },
  iconPayday: { backgroundColor: colors.mintWash },
  flex: { flex: 1 },
});
