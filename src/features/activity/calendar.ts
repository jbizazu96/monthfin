import { addDays, getDay } from 'date-fns';

import { billsForMonth, dueDatesInMonth, paidThisItem } from '@/features/bills/logic';
import { t } from '@/lib/i18n';
import { formatDate, formatMoney, monthInText, parseDateKey, toDateKey } from '@/lib/money';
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
  /** Names of the bills and repeating payments paid that day (a check mark on the day). */
  paidBills: string[];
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
  categoryId,
}: {
  month: MonthKey;
  entries: Entry[];
  recurring: RecurringItem[];
  today: DateKey;
  /** The day the budget started: no "nothing spent" dots before it. */
  startDate: DateKey | null;
  weekStartsOn: 0 | 1;
  /** Only this spending category: its spending and its bills (no money in, no dots). */
  categoryId?: string;
}): CalendarDay[][] {
  const shown = categoryId
    ? entries.filter((e) => e.categoryId === categoryId && isOut(e))
    : entries;
  const items = categoryId
    ? recurring.filter((r) => r.template?.categoryId === categoryId)
    : recurring;
  const bills = items.filter((r) => r.template && r.template.type !== 'income');
  const first = parseDateKey(`${month}-01`);
  const lead = (getDay(first) - weekStartsOn + 7) % 7;
  const upcoming = upcomingByDay(items, month, today);
  const days: CalendarDay[] = [];
  for (let d = addDays(first, -lead); ; d = addDays(d, 1)) {
    const date = toDateKey(d);
    const inMonth = date.startsWith(month);
    if (!inMonth && date > `${month}-01` && days.length % 7 === 0) break;
    const onDay = inMonth ? shown.filter((e) => e.date === date) : [];
    const outCents = onDay.filter(isOut).reduce((sum, e) => sum + e.amountCents, 0);
    const inCents = onDay
      .filter((e) => e.type === 'income')
      .reduce((sum, e) => sum + e.amountCents, 0);
    days.push({
      date,
      inMonth,
      inCents,
      outCents,
      noSpend:
        !categoryId &&
        inMonth &&
        date < today &&
        !!startDate &&
        date >= startDate &&
        !onDay.some(isOut),
      upcoming: inMonth ? (upcoming[date] ?? []) : [],
      paidBills: [
        ...new Set(
          onDay.flatMap((e) => bills.filter((b) => paidThisItem(e, b)).map((b) => b.name)),
        ),
      ],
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

/** How many days of the month had nothing spent (the green dots). */
export function noSpendCount(weeks: CalendarDay[][]): number {
  return weeks.flat().filter((d) => d.noSpend).length;
}

/**
 * Bills and repeating payments of `month` not paid yet (late ones included), in cents. With the
 * month's money left, this is what is still free to spend; paychecks to come are not counted
 * (no pay is guessed), so the number errs on the safe side.
 */
export function billsStillDue(
  recurring: RecurringItem[],
  entries: Entry[],
  month: MonthKey,
  today: DateKey,
): Cents {
  return billsForMonth(recurring, entries, month, today)
    .filter((line) => line.state !== 'paid')
    .reduce((sum, line) => sum + line.amountCents, 0);
}

/** Enough to call it a pattern: at least 4 weeks of days and 10 expenses. */
export const PATTERN_MIN_DAYS = 28;
export const PATTERN_MIN_ENTRIES = 10;
/** The top weekday holds at least this share of the spending (an even spread is 1/7, about 14%). */
export const PATTERN_MIN_SHARE = 0.25;

/**
 * The weekday that holds most of the everyday spending, when it clearly does: expenses (not
 * bills, which fall on fixed dates, nor debt payments) on days before `today`. 0 = Sunday.
 */
export function spendingPattern(
  entries: Entry[],
  today: DateKey,
): { weekday: number; share: number } | null {
  const spent = entries.filter((e) => e.type === 'expense' && !e.recurringId && e.date < today);
  if (spent.length < PATTERN_MIN_ENTRIES) return null;
  const first = spent.map((e) => e.date).sort()[0]!;
  const span = (parseDateKey(today).getTime() - parseDateKey(first).getTime()) / 86_400_000;
  if (span < PATTERN_MIN_DAYS) return null;
  const byDay = [0, 0, 0, 0, 0, 0, 0];
  for (const e of spent) byDay[getDay(parseDateKey(e.date))]! += e.amountCents;
  const total = byDay.reduce((a, b) => a + b, 0);
  if (total <= 0) return null;
  const top = byDay.indexOf(Math.max(...byDay));
  const share = byDay[top]! / total;
  return share >= PATTERN_MIN_SHARE ? { weekday: top, share } : null;
}

/** One day's expenses by category, in cents, for the calendar's donut (like the month's). */
export function dayByCategory(entries: Entry[], date: DateKey): Record<string, Cents> {
  const totals: Record<string, Cents> = {};
  for (const e of entries) {
    if (e.date !== date || e.type !== 'expense' || !e.categoryId) continue;
    totals[e.categoryId] = (totals[e.categoryId] ?? 0) + e.amountCents;
  }
  return totals;
}

/** At most this many category names in a day question. */
const QUESTION_CATEGORIES = 3;

/**
 * Coach questions for the tapped day on the calendar. Coach's summary has no day-by-day dates,
 * so each question carries the day's own facts (amounts, category and bill names; never notes).
 * Up to 2: what was spent, a day with nothing spent, bills or a payday ahead, money that came
 * in. A day with none of these gets general questions instead.
 */
export function dayQuestions({
  day,
  dayEntries,
  categoryNames,
  today,
  month,
}: {
  day: CalendarDay;
  dayEntries: Entry[];
  categoryNames: Record<string, string>;
  today: DateKey;
  month: MonthKey;
}): string[] {
  const date = formatDate(parseDateKey(day.date), t('dates.monthDay'));
  const questions: string[] = [];
  if (day.outCents > 0) {
    const byCategory = new Map<string, Cents>();
    for (const e of dayEntries) {
      if (e.type !== 'expense' || !e.categoryId || !categoryNames[e.categoryId]) continue;
      byCategory.set(e.categoryId, (byCategory.get(e.categoryId) ?? 0) + e.amountCents);
    }
    const names = [...byCategory.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, QUESTION_CATEGORIES)
      .map(([id]) => categoryNames[id]!);
    const amount = formatMoney(day.outCents, { whole: true });
    questions.push(
      names.length > 0
        ? t('activity.askDaySpent', { amount, date, categories: names.join(', ') })
        : t('activity.askDaySpentPlain', { amount, date }),
    );
    questions.push(t('activity.askDayPlan', { date, month: monthInText(month, 'MMMM') }));
  }
  if (day.noSpend) questions.push(t('activity.askDayNoSpend', { date }));
  const bills = day.upcoming.filter((u) => u.kind === 'bill');
  if (bills.length > 0) {
    questions.push(
      t('activity.askDayBills', {
        amount: formatMoney(
          bills.reduce((sum, u) => sum + (u.amountCents ?? 0), 0),
          { whole: true },
        ),
        date,
        names: bills
          .slice(0, QUESTION_CATEGORIES)
          .map((u) => u.item.name)
          .join(', '),
      }),
    );
  }
  if (day.upcoming.some((u) => u.kind === 'payday')) {
    questions.push(t('activity.askDayPayday', { date }));
  }
  if (day.inCents > 0 && day.date <= today) {
    questions.push(
      t('activity.askDayIncome', { amount: formatMoney(day.inCents, { whole: true }), date }),
    );
  }
  // The day's own questions first (the chips keep the first one), then general ones, so the
  // chips change from one visit to the next.
  const thisMonth = today.startsWith(month);
  return [
    ...questions,
    t('activity.askMoreNoSpend'),
    ...(thisMonth ? [t('activity.askStillSpend'), t('activity.askDayWeek')] : []),
  ];
}
