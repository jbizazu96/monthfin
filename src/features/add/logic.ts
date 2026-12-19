import { addDays } from 'date-fns';

import { formatDate, parseDateKey, toDateKey } from '@/lib/money';
import type { DateKey, EntryType } from '@/types';
import { t } from '@/lib/i18n';

/** The four tabs of Quick add. */
export type Kind = 'expense' | 'income' | 'debt' | 'savings';

/** A category or account to tap. `quick` ones show first (set per category in onboarding). */
export interface Choice {
  id: string;
  label: string;
  quick: boolean;
  /** A second line, e.g. "$11,892 left" on a debt. */
  subtitle?: string;
}

/** Tiles shown before "More", the "More" tile included. */
export const PER_ROW = 4;

/** The entry type to save for a tab and, for Debt and Savings, the direction picked. */
export function entryTypeFor(kind: Kind, direction: EntryType | null): EntryType {
  switch (kind) {
    case 'expense':
      return 'expense';
    case 'income':
      return 'income';
    case 'debt':
      return direction === 'new_debt' ? 'new_debt' : 'debt_payment';
    case 'savings':
      return direction === 'savings_withdrawal' ? 'savings_withdrawal' : 'savings_deposit';
  }
}

/**
 * Which tiles to show. Collapsed: up to 3 (quick ones first) and a "More" tile when there are
 * others. The selected one is always shown, even if it is not a quick one.
 */
export function visibleChoices(
  choices: Choice[],
  selectedId: string | undefined,
  showAll: boolean,
): { shown: Choice[]; hasMore: boolean } {
  if (showAll || choices.length <= PER_ROW) return { shown: choices, hasMore: false };
  const ordered = [...choices.filter((c) => c.quick), ...choices.filter((c) => !c.quick)];
  const first = ordered.slice(0, PER_ROW - 1);
  const selected = ordered.find((c) => c.id === selectedId);
  if (selected && !first.includes(selected)) first[first.length - 1] = selected;
  return { shown: first, hasMore: true };
}

/** "Today", "Yesterday" or "Mon Dec 14". */
export function dateChipLabel(date: DateKey, today: DateKey): string {
  if (date === today) return t('dates.today');
  if (date === toDateKey(addDays(parseDateKey(today), -1))) return t('dates.yesterday');
  return formatDate(parseDateKey(date), t('dates.dayShort'));
}
