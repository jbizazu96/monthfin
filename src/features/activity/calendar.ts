import { addDays, getDay } from 'date-fns';

import { dueDatesInMonth } from '@/features/bills/logic';
import { parseDateKey, toDateKey } from '@/lib/money';
import type { Cents, DateKey, Entry, MonthKey, RecurringItem } from '@/types';

/** Something still to come on a day: a bill or repeating payment (usual amount) or a payday (no amount). */
export interface CalendarUpcoming {
  item: RecurringItem;
  kind: 'bill' | 'payday';
  /** The bill's usual amount; null for a payday (pay changes, so no amount is guessed). */
  amountCents: Cents | null;
}

export interface CalendarDay {
  date: DateKey;
  /** False for the days of the month before and after that fill the first and last weeks. */
  inMonth: boolean;
  /** Money in that day (income). */
  inCents: Cents;
  /** Money out that day: expenses and debt payments, like "Spent". */
  outCents: Cents;
  /** A past day with nothing spent (from when the budget started). */
  noSpend: boolean;
  /** Bills and paydays still to come (today and later). */
  upcoming: CalendarUpcoming[];
}

const isOut = (e: Entry) => e.type === 'expense' || e.type === 'debt_payment';

/**
 * The month as weeks of 7 days for Activity's Calendar view. Weeks start on Sunday in English
 * (US) and Monday in French. Past days show what came in and went out; days from today on show
 * bills due and paydays from the repeating items, so the calendar helps plan too.
 */
export function calendarWeeks({
  month,
  entries,
  recurring,
  today,
  startDate,
  weekStartsOn,
}: {
  month: MonthKey;
  entries: Entry[];
  recurring: RecurringItem[];
  today: DateKey;
  /** The day the budget started: no "nothing spent" dots before it. */
  startDate: DateKey | null;
  weekStartsOn: 0 | 1;
}): CalendarDay[][] {
  const first = parseDateKey(`${month}-01`);
  const lead = (getDay(first) - weekStartsOn + 7) % 7;
  const upcoming = upcomingByDay(recurring, month, today);
  const days: CalendarDay[] = [];
  for (let d = addDays(first, -lead); ; d = addDays(d, 1)) {
    const date = toDateKey(d);
    const inMonth = date.startsWith(month);
    if (!inMonth && date > `${month}-01` && days.length % 7 === 0) break;
    const onDay = inMonth ? entries.filter((e) => e.date === date) : [];
    const outCents = onDay.filter(isOut).reduce((sum, e) => sum + e.amountCents, 0);
    const inCents = onDay
      .filter((e) => e.type === 'income')
      .reduce((sum, e) => sum + e.amountCents, 0);
    days.push({
      date,
      inMonth,
      inCents,
      outCents,
      noSpend: inMonth && date < today && !!startDate && date >= startDate && !onDay.some(isOut),
      upcoming: inMonth ? (upcoming[date] ?? []) : [],
    });
  }
  const weeks: CalendarDay[][] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  return weeks;
}

/** Bills and paydays from today on in `month`, by day. Dates before an item's next date are done. */
export function upcomingByDay(
  recurring: RecurringItem[],
  month: MonthKey,
  today: DateKey,
): Record<DateKey, CalendarUpcoming[]> {
  const byDay: Record<DateKey, CalendarUpcoming[]> = {};
  for (const item of recurring) {
    if (!item.template) continue;
    const payday = item.template.type === 'income';
    for (const date of dueDatesInMonth(item, month)) {
      if (date < today || date < item.nextDate) continue;
      (byDay[date] ??= []).push({
        item,
        kind: payday ? 'payday' : 'bill',
        amountCents: payday ? null : item.template.amountCents,
      });
    }
  }
  for (const list of Object.values(byDay)) {
    list.sort((a, b) => a.kind.localeCompare(b.kind) || a.item.name.localeCompare(b.item.name));
  }
  return byDay;
}

/** The day picked when the calendar opens: today in this month, else the month's last day with entries. */
export function startDay(month: MonthKey, today: DateKey, entries: Entry[]): DateKey | null {
  if (today.startsWith(month)) return today;
  const dates = entries.filter((e) => e.month === month).map((e) => e.date);
  return dates.length ? dates.sort()[dates.length - 1]! : null;
}
