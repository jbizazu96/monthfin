import { addDays } from 'date-fns';

import {
  debtBalance,
  formatDate,
  paidOffShare,
  parseDateKey,
  savingsBalance,
  toDateKey,
  type BalanceEntry,
} from '@/lib/money';
import type { Account, Category, Cents, DateKey, EntryType } from '@/types';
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
/** The icon of the default "Other income" category (its name follows the language). */
export const OTHER_INCOME_ICON = 'plus';
/** Its default names, English and French, for older categories saved with another icon. */
const OTHER_INCOME_NAMES = ['other income', 'autres revenus', 'autre revenu'];

/**
 * Whether an entry needs a note before it saves (Josue's rules): every expense, so it's clear
 * later what the money went on, and income in "Other income", so it's clear where it came from.
 */
export function needsNote(
  type: EntryType,
  category: Pick<Category, 'kind' | 'icon' | 'name'> | undefined,
): boolean {
  if (type === 'expense') return true;
  if (type !== 'income' || category?.kind !== 'income') return false;
  return (
    category.icon === OTHER_INCOME_ICON ||
    OTHER_INCOME_NAMES.includes(category.name.trim().toLowerCase())
  );
}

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
  perRow = PER_ROW,
): { shown: Choice[]; hasMore: boolean } {
  if (showAll || choices.length <= perRow) return { shown: choices, hasMore: false };
  return { shown: firstChoices(choices, selectedId, perRow - 1), hasMore: true };
}

/** The first `count` choices, quick ones first, the selected one always among them. */
function firstChoices(choices: Choice[], selectedId: string | undefined, count: number): Choice[] {
  const ordered = [...choices.filter((c) => c.quick), ...choices.filter((c) => !c.quick)];
  const first = ordered.slice(0, count);
  const selected = ordered.find((c) => c.id === selectedId);
  if (selected && !first.includes(selected)) first[first.length - 1] = selected;
  return first;
}

/**
 * Quick add's category tiles: up to 7 (quick ones first, the picked one always shown), since
 * the last tile is always "More" (the full list, where a new category can be added).
 */
export function categoryTiles(
  choices: Choice[],
  selectedId: string | undefined,
  /** Tiles kept for something else (Income's "Carried over"). */
  reserved = 0,
): Choice[] {
  if (choices.length < TILE_COUNT - reserved) return choices;
  return firstChoices(choices, selectedId, TILE_COUNT - 1 - reserved);
}

/**
 * Income's "Carried over" tile (Josue's request): money left from last month, brought into
 * this one. It isn't a category: it saves a carry_over entry, which adds to money left
 * without counting as income.
 */
export const CARRY_ID = 'carry-over';

/** "Today", "Yesterday" or "Mon Dec 14". */
export function dateChipLabel(date: DateKey, today: DateKey): string {
  if (date === today) return t('dates.today');
  if (date === toDateKey(addDays(parseDateKey(today), -1))) return t('dates.yesterday');
  return formatDate(parseDateKey(date), t('dates.dayShort'));
}

/** Quick add's tiles: two rows of four, the last one "More". */
export const TILE_COUNT = 8;

/** What an expense does to its category this month, for the line under the amount. */
export interface BudgetImpact {
  /** Spent in that category that month, with this amount. */
  afterCents: Cents;
  /** The plan for it that month; null when it has none. */
  planCents: Cents | null;
  /** Plan minus spent (below zero: over). Null without a plan. */
  leftCents: Cents | null;
  /** Spent with this amount as a share of the plan (can pass 1). Null without a plan. */
  share: number | null;
}

export function budgetImpact(
  spentCents: Cents,
  planCents: Cents,
  amountCents: Cents,
): BudgetImpact {
  const afterCents = spentCents + amountCents;
  if (planCents <= 0) return { afterCents, planCents: null, leftCents: null, share: null };
  return {
    afterCents,
    planCents,
    leftCents: planCents - afterCents,
    share: afterCents / planCents,
  };
}

/** A debt after this payment (or new borrowing): what's left and the share paid off. */
export function debtImpact(
  account: Pick<Account, 'id' | 'type' | 'openingBalanceCents'>,
  entries: BalanceEntry[],
  type: EntryType,
  amountCents: Cents,
): { leftCents: Cents; share: number } {
  const all =
    amountCents > 0 ? [...entries, { type, amountCents, accountId: account.id }] : entries;
  return {
    leftCents: Math.max(0, debtBalance(account, all)),
    share: paidOffShare(account, all),
  };
}

/** A savings account's balance after this deposit or withdrawal (0 for a goal with none yet). */
export function savingsImpact(
  account: Pick<Account, 'id' | 'type' | 'openingBalanceCents'> | undefined,
  entries: BalanceEntry[],
  type: EntryType,
  amountCents: Cents,
): Cents {
  const before = account ? savingsBalance(account, entries) : 0;
  const after = type === 'savings_withdrawal' ? before - amountCents : before + amountCents;
  return Math.max(0, after);
}
