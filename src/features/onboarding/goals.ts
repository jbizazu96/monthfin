import { t, type TextKey } from '@/lib/i18n';
import type { Cents } from '@/types';

import type { DebtDraft, GoalDraft, GoalKind } from './draft';

/** A one-tap starter on the goals step. Nothing is filled in; the example only shows in the box. */
export interface GoalSuggestion {
  id: string;
  kind: GoalKind;
  name: string;
  /** Example amount shown in the empty box, e.g. "$5,000". */
  /** Example amount in cents for the empty box; null shows none. */
  example: Cents | null;
  /** Default "By when", in months from now. */
  months: number;
  /** For pay-off suggestions: which debt (DebtDraft.key). */
  debtKey?: string;
}

const SAVINGS: (Omit<GoalSuggestion, 'name'> & { name: TextKey })[] = [
  {
    id: 'emergency',
    kind: 'save',
    name: 'onboarding.goals.emergency',
    example: 500000,
    months: 12,
  },
  { id: 'vacation', kind: 'save', name: 'onboarding.goals.vacation', example: 250000, months: 8 },
  { id: 'home', kind: 'save', name: 'onboarding.goals.home', example: 2000000, months: 36 },
  { id: 'car', kind: 'save', name: 'onboarding.goals.car', example: 800000, months: 24 },
  {
    id: 'education',
    kind: 'save',
    name: 'onboarding.goals.education',
    example: 1000000,
    months: 36,
  },
];

/** Common savings goals, in the order they are offered, named in the person's language. */
export function savingsSuggestions(): GoalSuggestion[] {
  return SAVINGS.map((goal) => ({ ...goal, name: t(goal.name) }));
}

/** Default "By when" for paying off a debt. */
const PAY_OFF_MONTHS = 24;

/**
 * Suggestions not used yet: one "Pay off …" per debt without a pay-off goal, then the savings
 * goals whose name is not taken (so "Vacation" disappears once it is added).
 */
export function goalSuggestions(
  debts: Pick<DebtDraft, 'key' | 'name' | 'balanceCents'>[],
  goals: Pick<GoalDraft, 'name' | 'debtKey'>[],
): GoalSuggestion[] {
  const taken = new Set(goals.map((goal) => goal.name.trim().toLowerCase()));
  const paidOff = new Set(goals.map((goal) => goal.debtKey).filter(Boolean));
  const payOff: GoalSuggestion[] = debts
    .filter((debt) => !paidOff.has(debt.key))
    .map((debt) => ({
      id: `pay_off:${debt.key}`,
      kind: 'pay_off',
      name: t('onboarding.goals.payOff', { name: debt.name }),
      example: null,
      months: PAY_OFF_MONTHS,
      debtKey: debt.key,
    }));
  return [...payOff, ...savingsSuggestions().filter((s) => !taken.has(s.name.toLowerCase()))];
}
