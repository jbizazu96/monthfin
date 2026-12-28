import { AmountSheet } from '@/components';
import { markBillPaid, reportWriteError, updateEntry, useEntriesInMonth } from '@/lib/firebase';
import { showDialog } from '@/lib/dialog';
import {
  formatDate,
  formatMoney,
  formatMonth,
  monthInText,
  monthOfDateKey,
  parseDateKey,
} from '@/lib/money';
import type { DateKey, Entry, RecurringItem } from '@/types';
import { t, useT } from '@/lib/i18n';

import { earlierOpenDue } from './logic';

interface Props {
  hid: string;
  uid: string;
  today: DateKey;
  /** The bill whose Paid was tapped; null when the popup is closed. */
  item: RecurringItem | null;
  onClose: () => void;
}

/**
 * "Paid" on a bill or debt payment (Home's Bills coming up, Bills): asks what was really paid
 * (Josue's rule: electric or phone change month to month). It starts on the usual amount, so
 * Save is one tap when nothing changed; typing replaces it. Cancel logs nothing.
 */
export function PaidSheet({ hid, uid, today, item, onClose }: Props) {
  const t = useT();
  // This month's entries: whether an earlier due date this month is still open (see below).
  const entries = useEntriesInMonth(hid, monthOfDateKey(today));
  return (
    <AmountSheet
      visible={item !== null}
      title={item ? t('cards.paidTitle', { name: item.name }) : t('home.paid')}
      startCents={item?.template.amountCents}
      hint={
        item
          ? t('cards.paidUsually', { amount: formatMoney(item.template.amountCents) })
          : undefined
      }
      onCancel={onClose}
      onSave={(amountCents) => {
        if (item) {
          const pay = (advance: boolean) =>
            // Not awaited: the bill leaves the list as soon as the phone saves it.
            markBillPaid(hid, item, { date: today, memberId: uid, amountCents }, advance).catch(
              reportWriteError('markBillPaid'),
            );
          const earlier = earlierOpenDue(item, entries ?? [], today);
          if (earlier) {
            // Rent paid on December 28th while January's is next and nothing paid December's:
            // ask which one it is (Josue's rule), once the sheet has closed.
            setTimeout(() => askWhichPayment(item, earlier, pay), POPUP_GAP_MS);
          } else {
            pay(true);
          }
        }
        onClose();
      }}
    />
  );
}

/** Wait for the sheet to close before a popup opens (iPhone: a popup over a closing sheet). */
const POPUP_GAP_MS = 400;

/**
 * "Which Rent payment is this?": December's (due Dec 1, still open) or January's (the next one).
 * Must be answered: the amount is already typed. December keeps January due; January works
 * like before (December stays as it was).
 */
export function askWhichPayment(
  item: RecurringItem,
  earlier: DateKey,
  pay: (advance: boolean) => void,
) {
  const day = (date: DateKey) => formatDate(parseDateKey(date), t('dates.monthDay'));
  const month = (date: DateKey) => monthInText(monthOfDateKey(date), 'MMMM');
  showDialog({
    tone: 'question',
    title: t('bills.whichTitle', { name: item.name }),
    message: t('bills.whichBody', {
      name: item.name,
      earlier: day(earlier),
      next: day(item.nextDate),
      month: month(earlier),
    }),
    confirm: {
      label: t('bills.whichFor', { month: formatMonthName(earlier), date: day(earlier) }),
      onPress: () => pay(false),
    },
    cancel: {
      label: t('bills.whichFor', {
        month: formatMonthName(item.nextDate),
        date: day(item.nextDate),
      }),
      onPress: () => pay(true),
    },
    choice: true,
  });
}

/** "December" with a capital in both languages (a button label). */
function formatMonthName(date: DateKey): string {
  return formatMonth(monthOfDateKey(date), 'MMMM');
}

interface EditProps {
  hid: string;
  /** The bill and the payment being changed; null when the popup is closed. */
  editing: { item: RecurringItem; entry: Entry } | null;
  onClose: () => void;
}

/**
 * "Change amount" on a paid bill (Bills): the number pad on what was paid, then the payment
 * entry gets the new amount (its month totals move with it). The bill stays paid.
 */
export function ChangePaidSheet({ hid, editing, onClose }: EditProps) {
  const t = useT();
  return (
    <AmountSheet
      visible={editing !== null}
      title={editing ? t('bills.changePaidTitle', { name: editing.item.name }) : t('home.paid')}
      startCents={editing?.entry.amountCents}
      hint={
        editing
          ? t('bills.changePaidHint', { amount: formatMoney(editing.entry.amountCents) })
          : undefined
      }
      onCancel={onClose}
      onSave={(amountCents) => {
        if (editing) {
          const { entry } = editing;
          updateEntry(hid, entry, {
            type: entry.type,
            amountCents,
            date: entry.date,
            categoryId: entry.categoryId,
            accountId: entry.accountId,
            note: entry.note,
            recurringId: entry.recurringId,
          }).catch(reportWriteError('updateEntry'));
        }
        onClose();
      }}
    />
  );
}
