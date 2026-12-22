import { router } from 'expo-router';
import { Banknote, CalendarClock } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Loading, Money } from '@/components';
import { EntryRow, entryNames } from '@/features/entries/EntryRow';
import { shortMoney } from '@/features/coach/logic';
import { useAccounts, useEntriesInMonth, useRecurring } from '@/lib/firebase';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { useLanguage, useT } from '@/lib/i18n';
import {
  emptySummary,
  formatDate,
  formatMoney,
  income,
  moneyLeft,
  parseDateKey,
  spending,
  toDateKey,
} from '@/lib/money';
import { colors, radius, sizes, space } from '@/theme';
import type { Category, DateKey, MonthKey, MonthSummary } from '@/types';

import { calendarWeeks, startDay, type CalendarDay } from './calendar';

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
}: {
  hid: string;
  month: MonthKey;
  summary: MonthSummary | undefined;
  categories: Category[];
  members: Record<string, { name: string }>;
  startDate: DateKey | null;
}) {
  const t = useT();
  const large = useLargeText();
  const language = useLanguage();
  const entries = useEntriesInMonth(hid, month);
  const recurring = useRecurring(hid);
  const accounts = useAccounts(hid);
  const today = toDateKey(new Date());
  const [picked, setPicked] = useState<{ month: MonthKey; date: DateKey } | null>(null);

  if (!entries || !recurring || !accounts) return <Loading />;
  // Weeks start on Sunday in the US and on Monday in France.
  const weekStartsOn = language === 'fr' ? 1 : 0;
  const weeks = calendarWeeks({ month, entries, recurring, today, startDate, weekStartsOn });
  const letters = t('dates.weekdays').split(' ');
  const weekdays = [...letters.slice(weekStartsOn), ...letters.slice(0, weekStartsOn)];
  const selected = picked?.month === month ? picked.date : startDay(month, today, entries);
  const day = weeks.flat().find((d) => d.date === selected && d.inMonth);
  const totals = summary ?? emptySummary();
  const names = entryNames(categories, accounts, members);
  const dayEntries = day ? entries.filter((e) => e.date === day.date) : [];

  return (
    <View style={styles.list}>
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
          <Legend dot={styles.dotNoSpend} label={t('activity.calNoSpend')} />
          <Legend dot={styles.dotBill} label={t('activity.calBill')} />
          <Legend dot={styles.dotPayday} label={t('activity.calPayday')} />
        </View>
      </Card>

      <Card style={[styles.totals, large && styles.totalsStacked]}>
        <Total label={t('activity.income')} cents={income(totals)} />
        <Total label={t('activity.spent')} cents={spending(totals)} />
        <Total label={t('activity.calLeft')} cents={moneyLeft(totals)} />
      </Card>

      {day ? (
        <View style={styles.section}>
          <AppText variant="h2" accessibilityRole="header">
            {formatDate(parseDateKey(day.date), t('dates.weekdayDayLong'))}
          </AppText>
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
                <EntryRow key={entry.id} entry={entry} names={names} divider={index > 0} readOnly />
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
          <Button
            variant="secondary"
            label={t('home.seeAllEntries')}
            onPress={() => router.push({ pathname: '/entries', params: { month } })}
          />
        </View>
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

function Total({ label, cents }: { label: string; cents: number }) {
  return (
    <View style={styles.total}>
      <AppText variant="caption" color="inkMuted">
        {label}
      </AppText>
      <Money cents={cents} whole color={cents < 0 ? 'overInk' : 'ink'} />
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
  dots: { flexDirection: 'row', gap: 3, marginTop: 2 },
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
  totals: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md },
  totalsStacked: { flexDirection: 'column' },
  total: { gap: 2 },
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
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBill: { backgroundColor: colors.amberWash },
  iconPayday: { backgroundColor: colors.mintWash },
  flex: { flex: 1 },
});
