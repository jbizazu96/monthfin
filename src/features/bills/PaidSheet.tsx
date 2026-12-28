import { AmountSheet } from '@/components';
import { markBillPaid, reportWriteError, updateEntry } from '@/lib/firebase';
import { formatMoney } from '@/lib/money';
import type { DateKey, Entry, RecurringItem } from '@/types';
import { useT } from '@/lib/i18n';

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
          // Not awaited: the bill leaves the list as soon as the phone saves it.
          markBillPaid(hid, item, { date: today, memberId: uid, amountCents }).catch(
            reportWriteError('markBillPaid'),
          );
        }
        onClose();
      }}
    />
  );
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
