import type { DebtDraft, GoalDraft, GoalKind } from './draft';

/** A one-tap starter on the goals step. Nothing is filled in; the example only shows in the box. */
export interface GoalSuggestion {
  id: string;
  kind: GoalKind;
  name: string;
  /** Example amount shown in the empty box, e.g. "$5,000". */
  example: string;
  /** Default "By when", in months from now. */
  months: number;
  /** For pay-off suggestions: which debt (DebtDraft.key). */
  debtKey?: string;
}

/** Common savings goals, in the order they are offered. */
export const SAVINGS_SUGGESTIONS: GoalSuggestion[] = [
  { id: 'emergency', kind: 'save', name: 'Emergency fund', example: '$5,000', months: 12 },
  { id: 'vacation', kind: 'save', name: 'Vacation', example: '$2,500', months: 8 },
  { id: 'home', kind: 'save', name: 'Home down payment', example: '$20,000', months: 36 },
  { id: 'car', kind: 'save', name: 'New car', example: '$8,000', months: 24 },
  { id: 'education', kind: 'save', name: 'Education', example: '$10,000', months: 36 },
];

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
      name: `Pay off ${debt.name}`,
      example: '',
      months: PAY_OFF_MONTHS,
      debtKey: debt.key,
    }));
  return [...payOff, ...SAVINGS_SUGGESTIONS.filter((s) => !taken.has(s.name.toLowerCase()))];
}
