import { addDays, addMonths, addYears, getDaysInMonth, setDate, startOfMonth } from 'date-fns';

import { currentLanguage, t } from '@/lib/i18n';
import { formatMoney, nextPayday, parseDateKey, toDateKey } from '@/lib/money';
import { paymentCoversBill } from '@/features/debts/logic';
import type { Cents, DateKey, Entry, EntryType, Frequency, MonthKey, RecurringItem } from '@/types';

/**
 * The bill an entry logged in Quick add pays: the soonest one of that type in that category
 * that is due within two weeks of the entry's date (or late). Rent logged as an expense in
 * Rent pays the Rent bill, so it isn't still shown as due.
 */
export function billForPayment(
  items: RecurringItem[],
  type: EntryType,
  categoryId: string,
  date: DateKey,
): RecurringItem | undefined {
  return items
    .filter(
      (item) =>
        item.template?.type === type &&
        item.template.categoryId === categoryId &&
        paymentCoversBill(item, date),
    )
    .sort((a, b) => a.nextDate.localeCompare(b.nextDate))[0];
}

/** A Paid button shows for bills due within this many days (and late ones). */
export const PAY_SOON_DAYS = 7;

/** "Monthly", "Every 2 weeks", … in the app's language. */
export function frequencyLabel(frequency: Frequency): string {
  return t(`bills.${frequency}`);
}

/** The due date before `date` for a repeating item (the opposite of nextPayday). */
export function previousDue(date: DateKey, frequency: Frequency, dueDay?: number): DateKey {
  const current = parseDateKey(date);
  switch (frequency) {
    case 'weekly':
      return toDateKey(addDays(current, -7));
    case 'biweekly':
      return toDateKey(addDays(current, -14));
    case 'monthly': {
      const prev = addMonths(startOfMonth(current), -1);
      return toDateKey(setDate(prev, Math.min(dueDay ?? current.getDate(), getDaysInMonth(prev))));
    }
    case 'yearly':
      return toDateKey(addYears(current, -1));
  }
}

/** Every due date of an item that falls in `month`, earliest first. */
export function dueDatesInMonth(item: RecurringItem, month: MonthKey): DateKey[] {
  const first = `${month}-01`;
  const last = `${month}-31`;
  const dates: DateKey[] = [];
  // Never more than 6 a month (weekly); the cap just guards against bad data.
  for (
    let d = item.nextDate, i = 0;
    d <= last && i < 400;
    d = nextPayday(d, item.frequency, item.dueDay), i++
  ) {
    if (d >= first) dates.push(d);
  }
  // Back to any earlier month (Activity's "Log for this day" in June): walk back until the
  // month starts. It used to stop after 10 due dates, so weekly or every-2-weeks pay found no
  // payday a few months back. 400 steps is about 8 years of weekly pay.
  for (
    let d = previousDue(item.nextDate, item.frequency, item.dueDay), i = 0;
    d >= first && i < 400;
    d = previousDue(d, item.frequency, item.dueDay), i++
  ) {
    if (d <= last) dates.unshift(d);
  }
  return dates;
}

/** Whether an entry paid this item: linked to it, or (older entries) logged by "Paid" with its name. */
export function paidThisItem(entry: Entry, item: RecurringItem): boolean {
  if (entry.recurringId) return entry.recurringId === item.id;
  return (
    entry.note === item.name &&
    entry.type === item.template.type &&
    entry.categoryId === item.template.categoryId &&
    entry.accountId === item.template.accountId
  );
}

export type BillState = 'paid' | 'late' | 'due' | 'upcoming';

export interface BillLine {
  item: RecurringItem;
  date: DateKey;
  amountCents: Cents;
  state: BillState;
  /** Only the next due one can be marked paid (marking moves the item to its next date). */
  canPay: boolean;
  /** A paid line: the entry that paid it (this month's), so its amount can be changed. */
  entry?: Entry;
  /**
   * A paid line that can go back to not paid: the item's last payment, logged this month
   * (Josue's rule: never a payment from an earlier month).
   */
  canUndo?: boolean;
}

/**
 * A due date a payment on `date` might be for, besides the bill's next one (Josue's rule: rent
 * paid on December 28th can be December's or January's). The due date before the next one,
 * when it falls in the payment's month, on or before that day, and nothing in that month paid
 * the bill yet. Null when there is no doubt: the payment pays the next due date.
 */
export function earlierOpenDue(
  item: RecurringItem,
  entries: Entry[],
  date: DateKey,
): DateKey | null {
  if (!item.template || item.template.type === 'income') return null;
  const month = date.slice(0, 7);
  const earlier = previousDue(item.nextDate, item.frequency, item.dueDay);
  if (earlier.slice(0, 7) !== month || earlier > date) return null;
  if (entries.some((e) => e.month === month && paidThisItem(e, item))) return null;
  return earlier;
}

/** The latest payment of a bill among `entries` (latest date, then latest logged). */
export function latestPayment(item: RecurringItem, entries: Entry[]): Entry | undefined {
  return entries
    .filter((e) => paidThisItem(e, item))
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0),
    )[0];
}

/**
 * Where a bill's next due date goes back to when `entry` (its payment) is undone: the due date
 * before the next one. Only for the item's last payment, so an older payment never moves the
 * bill back past a newer one; null when it can't be undone (income, or not the last one).
 */
export function undoPaidDate(
  item: RecurringItem,
  entry: Entry,
  entries: Entry[],
  today: DateKey,
): DateKey | null {
  if (!item.template || item.template.type === 'income') return null;
  if (entry.month !== today.slice(0, 7)) return null;
  if (latestPayment(item, entries)?.id !== entry.id) return null;
  return previousDue(item.nextDate, item.frequency, item.dueDay);
}

/**
 * Mockup 24: this month's bills and repeating payments (not income). Due dates already behind
 * the item's next date are paid when a payment for it was logged this month; ones from before
 * the item was tracked are left out. A bill still due from last month shows as late.
 */
export function billsForMonth(
  items: RecurringItem[],
  entries: Entry[],
  month: MonthKey,
  today: DateKey,
): BillLine[] {
  const soon = toDateKey(addDays(parseDateKey(today), PAY_SOON_DAYS));
  const lines: BillLine[] = [];
  for (const item of items) {
    if (!item.template || item.template.type === 'income') continue;
    const payments = entries
      .filter((e) => e.month === month && paidThisItem(e, item))
      .sort((a, b) => a.date.localeCompare(b.date));
    const dates = dueDatesInMonth(item, month);
    if (item.nextDate < `${month}-01`) dates.unshift(item.nextDate);
    // Payments go to the latest due dates first. Rent for January 1st paid on December 27th
    // pays January (shown under "Coming in January"), not December 1st, which was paid
    // before December. It used to pair with December 1st, so one payment showed twice.
    let ahead = 0;
    for (
      let d = nextPayday(dates[dates.length - 1] ?? item.nextDate, item.frequency, item.dueDay);
      d < item.nextDate && d > `${month}-31` && ahead < 400;
      d = nextPayday(d, item.frequency, item.dueDay)
    ) {
      ahead++;
    }
    const own = payments.slice(0, Math.max(0, payments.length - ahead));
    const behind = dates.filter((date) => date < item.nextDate).length;
    // Line up the month's own payments with its last due dates behind the next one.
    let paidIndex = own.length - behind;
    for (const date of dates) {
      if (date < item.nextDate) {
        const payment = paidIndex >= 0 ? own[paidIndex] : undefined;
        paidIndex++;
        if (payment) {
          lines.push({
            item,
            date,
            amountCents: payment.amountCents,
            state: 'paid',
            canPay: false,
            entry: payment,
            canUndo:
              payment.month === today.slice(0, 7) &&
              undoPaidDate(item, payment, entries, today) === date,
          });
        }
        continue;
      }
      const isNext = date === item.nextDate;
      const state: BillState = date < today ? 'late' : date <= soon ? 'due' : 'upcoming';
      lines.push({
        item,
        date,
        amountCents: item.template.amountCents,
        state,
        canPay: isNext && state !== 'upcoming',
      });
    }
  }
  return lines.sort(
    (a, b) => a.date.localeCompare(b.date) || a.item.name.localeCompare(b.item.name),
  );
}

/**
 * Next month's bills and repeating payments (not income), every due date. Ones already behind
 * the item's next date were paid ahead (rent for the 1st paid in late December).
 */
export function billsNextMonth(
  items: RecurringItem[],
  nextMonth: MonthKey,
  /** This month's entries and today: a bill paid ahead this month can be undone or changed. */
  thisMonth?: { entries: Entry[]; today: DateKey },
): BillLine[] {
  const lines: BillLine[] = [];
  for (const item of items) {
    if (!item.template || item.template.type === 'income') continue;
    for (const date of dueDatesInMonth(item, nextMonth)) {
      const paid = date < item.nextDate;
      const last = paid && thisMonth ? latestPayment(item, thisMonth.entries) : undefined;
      // The payment logged this month for the last due date paid ahead.
      const entry =
        last && undoPaidDate(item, last, thisMonth!.entries, thisMonth!.today) === date
          ? last
          : undefined;
      lines.push({
        item,
        date,
        amountCents: entry?.amountCents ?? item.template.amountCents,
        state: paid ? 'paid' : 'upcoming',
        canPay: false,
        ...(entry ? { entry, canUndo: true } : {}),
      });
    }
  }
  return lines.sort(
    (a, b) => a.date.localeCompare(b.date) || a.item.name.localeCompare(b.item.name),
  );
}

export function billTotals(lines: BillLine[]): { paidCents: Cents; leftCents: Cents } {
  let paidCents = 0;
  let leftCents = 0;
  for (const line of lines) {
    if (line.state === 'paid') paidCents += line.amountCents;
    else leftCents += line.amountCents;
  }
  return { paidCents, leftCents };
}

/** "Monthly · $984.04" or "Debt · monthly · $350.00". */
export function billSubtitle(item: RecurringItem, amountCents: Cents): string {
  const often = frequencyLabel(item.frequency);
  const prefix =
    item.template.type === 'debt_payment'
      ? t('bills.debtOften', { often: often.toLowerCase() })
      : often;
  return `${prefix} · ${formatMoney(amountCents)}`;
}

/** "Paychecks repeat too: next one Dec 19, $2,596." or null with no paychecks. */
export function nextPaycheckLine(
  items: RecurringItem[],
  format: (date: DateKey) => string,
): string | null {
  const next = items
    .filter((item) => item.template?.type === 'income')
    .sort((a, b) => a.nextDate.localeCompare(b.nextDate))[0];
  if (!next) return null;
  return t(next.estimate ? 'bills.nextPaycheckAbout' : 'bills.nextPaycheck', {
    date: format(next.nextDate),
    amount: formatMoney(next.template.amountCents, { whole: true }),
  });
}

/** "20th", "1st", "22nd", "13th". */
export function ordinal(day: number): string {
  // French says "le 1er", then "le 2", "le 15".
  if (currentLanguage() === 'fr') return day === 1 ? '1er' : String(day);
  const teen = day % 100 >= 11 && day % 100 <= 13;
  const suffix = teen
    ? 'th'
    : (({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[day % 10] ?? 'th');
  return `${day}${suffix}`;
}

/** "Then the 20th of each month", "Then every 2 weeks", … for the new-bill form. */
export function repeatHint(frequency: Frequency, firstDue: DateKey): string {
  const date = parseDateKey(firstDue);
  switch (frequency) {
    case 'monthly':
      return t('bills.thenMonthly', { day: ordinal(date.getDate()) });
    case 'weekly':
      return t('bills.thenWeekly');
    case 'biweekly':
      return t('bills.thenBiweekly');
    case 'yearly':
      return t('bills.thenYearly');
  }
}
