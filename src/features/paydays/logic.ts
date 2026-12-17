import { differenceInCalendarDays } from 'date-fns';

import type { BillReminder, PaydayReminder } from '@/lib/notifications';
import { parseDateKey } from '@/lib/money';
import type { DateKey, RecurringItem } from '@/types';

/** Paychecks whose payday has come and that still need their real amount, oldest first. */
export function duePaychecks(items: RecurringItem[], today: DateKey): RecurringItem[] {
  return items
    .filter((item) => item.template?.type === 'income' && item.remind && item.nextDate <= today)
    .sort((a, b) => a.nextDate.localeCompare(b.nextDate) || a.name.localeCompare(b.name));
}

/** Which day chips "Paid on" offers: back from today to a few days before the expected day. */
export function paidOnDays(expected: DateKey, today: DateKey): number {
  const late = differenceInCalendarDays(parseDateKey(today), parseDateKey(expected));
  return Math.min(Math.max(late + 4, 7), 62);
}

/** What the phone should remind about, from the household's recurring items. */
export function reminderInputs(items: RecurringItem[]): {
  bills: BillReminder[];
  paydays: PaydayReminder[];
} {
  const bills: BillReminder[] = [];
  const paydays: PaydayReminder[] = [];
  for (const item of items) {
    if (!item.remind || !item.template) continue;
    if (item.template.type === 'income') {
      paydays.push({ nextDate: item.nextDate, frequency: item.frequency, dueDay: item.dueDay });
    } else {
      bills.push({
        name: item.name,
        nextDate: item.nextDate,
        frequency: item.frequency,
        dueDay: item.dueDay,
      });
    }
  }
  return { bills, paydays };
}
