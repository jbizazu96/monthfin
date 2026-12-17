import { loanType, type LoanKind } from '@/features/loan/logic';
import { type AffordLevel, formatMoney, formatMonth, loanPayment } from '@/lib/money';
import type {
  Category,
  Cents,
  MonthKey,
  MonthSummary,
  PurchaseKind,
  PurchasePay,
  PurchasePlan,
} from '@/types';

// Big purchase planner (design/MonthFin-big-purchase-and-debt-payoff.pdf, flow A).
// The money math is in src/lib/money/affordability.ts; this file holds the planner's choices
// and words.

export interface PurchaseKindOption {
  kind: PurchaseKind;
  label: string;
  /** Name filled in when this kind is picked and the name is still empty or a default. */
  defaultName: string;
  /** Rate and length suggestions come from this Loan calculator type. */
  loanKind: LoanKind;
  /** What the "new monthly costs" line is called for this kind, or null to hide it. */
  runningLabel: string | null;
}

export const PURCHASE_KINDS: PurchaseKindOption[] = [
  {
    kind: 'car',
    label: 'Car',
    defaultName: 'Family car',
    loanKind: 'car',
    runningLabel: 'Insurance and gas',
  },
  {
    kind: 'home_repair',
    label: 'Home repair',
    defaultName: 'Home repair',
    loanKind: 'personal',
    runningLabel: null,
  },
  {
    kind: 'trip',
    label: 'Trip',
    defaultName: 'Family trip',
    loanKind: 'personal',
    runningLabel: null,
  },
  {
    kind: 'furniture',
    label: 'Furniture',
    defaultName: 'New furniture',
    loanKind: 'personal',
    runningLabel: null,
  },
  {
    kind: 'other',
    label: 'Other',
    defaultName: '',
    loanKind: 'other',
    runningLabel: 'New monthly costs',
  },
];

export function purchaseKind(kind: PurchaseKind): PurchaseKindOption {
  return PURCHASE_KINDS.find((k) => k.kind === kind) ?? PURCHASE_KINDS[PURCHASE_KINDS.length - 1];
}

export const PAY_OPTIONS: { value: PurchasePay; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'loan', label: 'Loan' },
  { value: 'mix', label: 'Mix' },
];

/** The suggested yearly rate (percent) and length for a kind's loan, from the Loan calculator. */
export function loanDefaults(kind: PurchaseKind): { apr: number; termMonths: number } {
  const type = loanType(purchaseKind(kind).loanKind);
  return { apr: Number(type.rateExample), termMonths: type.terms[0] };
}

/** The loan lengths offered as chips for a kind, shortest first. */
export function termChoices(kind: PurchaseKind): number[] {
  return [...loanType(purchaseKind(kind).loanKind).terms].sort((a, b) => a - b);
}

export interface PurchaseNumbers {
  /** What must be saved before buying. */
  saveCents: Cents;
  /** What is borrowed. */
  loanCents: Cents;
  /** The monthly loan payment after buying. */
  paymentCents: Cents;
}

/** Cash: save it all. Loan: borrow it all. Mix: save the down payment, borrow the rest. */
export function purchaseNumbers(plan: PurchasePlan): PurchaseNumbers {
  const down = Math.min(plan.downPaymentCents, plan.priceCents);
  const saveCents = plan.pay === 'cash' ? plan.priceCents : plan.pay === 'mix' ? down : 0;
  const loanCents = plan.pay === 'cash' ? 0 : plan.priceCents - saveCents;
  return {
    saveCents,
    loanCents,
    paymentCents: loanPayment(loanCents, plan.rateBps / 100, plan.termMonths),
  };
}

export interface Verdict {
  badge: string;
  title: string;
  body: string;
}

/** The headline of "Can we afford it?". Tight is a nudge, never a no, and never red. */
export function verdictText(input: {
  level: AffordLevel;
  share: number;
  monthlyCents: Cents;
  saveCents: Cents;
  pay: PurchasePay;
  startMonth: MonthKey;
  /** A later month where it stops being tight, when it is tight now. */
  betterMonth: MonthKey | null;
}): Verdict {
  const { level, share, monthlyCents, saveCents, pay, startMonth, betterMonth } = input;
  const money = (c: Cents) => formatMoney(c, { whole: true });
  const what = pay === 'mix' ? `the ${money(saveCents)} down payment` : 'it';
  const plan =
    saveCents > 0
      ? `Set aside ${money(monthlyCents)} a month from ${formatMonth(startMonth, 'MMMM')} for ${what}.`
      : 'Nothing to save first. The loan payment fits in a usual month.';
  if (level === 'comfortable')
    return { badge: 'Comfortable', title: 'Yes, comfortably', body: plan };
  if (level === 'doable') return { badge: 'Doable', title: 'Yes, with a plan', body: plan };
  const later = betterMonth
    ? ` ${formatMonth(betterMonth)} works better.`
    : ' A lower price or a later month would help.';
  if (share > 1) {
    return {
      badge: 'Tight',
      title: 'Not yet',
      body: `It takes more than you usually have left.${later}`,
    };
  }
  return {
    badge: 'Tight',
    title: 'Yes, if things stay steady',
    body: `It takes most of what you usually have left.${later}`,
  };
}

export interface Trim {
  categoryId: string;
  name: string;
  /** The plan now, and the trimmed plan. */
  planCents: Cents;
  trimmedCents: Cents;
  /** How much it frees each month. */
  cents: Cents;
}

/** At most this many trims are suggested. */
const MAX_TRIMS = 2;

/**
 * Small trims to categories that usually use all of their plan (90% or more on average over
 * the finished months): 15% of the plan, rounded down to $10. The biggest overspenders first.
 */
export function suggestTrims(input: {
  categories: Pick<Category, 'id' | 'name' | 'kind' | 'archived'>[];
  plan: Record<string, Cents>;
  summaries: Record<MonthKey, MonthSummary>;
  currentMonth: MonthKey;
}): Trim[] {
  const { categories, plan, summaries, currentMonth } = input;
  const finished = Object.keys(summaries)
    .filter((m) => m < currentMonth && summaries[m].entryCount > 0)
    .sort()
    .slice(-6);
  if (finished.length === 0) return [];
  return categories
    .filter((c) => c.kind === 'expense' && !c.archived && (plan[c.id] ?? 0) > 0)
    .map((c) => {
      const planCents = plan[c.id];
      const spent =
        finished.reduce((sum, m) => sum + (summaries[m].byCategory[c.id] ?? 0), 0) /
        finished.length;
      const cents = Math.floor((planCents * 0.15) / 1000) * 1000;
      return { c, planCents, spent, cents };
    })
    .filter(({ planCents, spent, cents }) => spent >= planCents * 0.9 && cents > 0)
    .sort((a, b) => b.spent - b.planCents - (a.spent - a.planCents))
    .slice(0, MAX_TRIMS)
    .map(({ c, planCents, cents }) => ({
      categoryId: c.id,
      name: c.name,
      planCents,
      trimmedCents: planCents - cents,
      cents,
    }));
}

/** Up to this share of the usual money left is taken without asking for trims. */
export const COMFORT_SHARE = 0.4;

export interface Sources {
  /** From the money usually left over. */
  fromLeftCents: Cents;
  /** Trims offered (empty when money left over covers it comfortably). */
  trims: Trim[];
}

/**
 * Where the monthly amount comes from (step 2): money left over covers it when that takes
 * under 40%; otherwise trims make up part, and money left over the rest.
 */
export function purchaseSources(needCents: Cents, availableCents: Cents, trims: Trim[]): Sources {
  const left = Math.max(0, availableCents);
  if (needCents <= left * COMFORT_SHARE || trims.length === 0) {
    return { fromLeftCents: Math.min(needCents, left), trims: [] };
  }
  const offered: Trim[] = [];
  let trimmed = 0;
  for (const trim of trims) {
    if (trimmed >= needCents) break;
    offered.push(trim);
    trimmed += trim.cents;
  }
  return { fromLeftCents: Math.min(left, Math.max(0, needCents - trimmed)), trims: offered };
}

/** Each month's amount: money left over plus the trims that are on. */
export function monthlyFromSources(sources: Sources, on: Record<string, boolean>): Cents {
  return sources.trims.reduce(
    (sum, trim) => sum + (on[trim.categoryId] ? trim.cents : 0),
    sources.fromLeftCents,
  );
}

/** The plan for the trimmed month: the current plan with the trims that are on. */
export function trimmedPlan(
  plan: Record<string, Cents>,
  trims: Trim[],
  on: Record<string, boolean>,
): Record<string, Cents> | null {
  const chosen = trims.filter((t) => on[t.categoryId]);
  if (chosen.length === 0) return null;
  const next = { ...plan };
  for (const trim of chosen) next[trim.categoryId] = trim.trimmedCents;
  return next;
}

/** "Car · June 2027": the kind and month, shown under a purchase goal. */
export function purchaseLabel(plan: PurchasePlan, targetMonth: MonthKey): string {
  return `${purchaseKind(plan.kind).label} · ${formatMonth(targetMonth)}`;
}

/** What step 1 passes to steps 2 and 3, as route params (text). */
export interface PurchaseDraft {
  name: string;
  month: MonthKey;
  plan: PurchasePlan;
}

export type PurchaseParams = Record<
  'name' | 'month' | 'kind' | 'price' | 'pay' | 'down' | 'rate' | 'term' | 'running',
  string
>;

export function draftToParams(draft: PurchaseDraft): PurchaseParams {
  const { plan } = draft;
  return {
    name: draft.name,
    month: draft.month,
    kind: plan.kind,
    price: String(plan.priceCents),
    pay: plan.pay,
    down: String(plan.downPaymentCents),
    rate: String(plan.rateBps),
    term: String(plan.termMonths),
    running: String(plan.runningCents),
  };
}

const KINDS = PURCHASE_KINDS.map((k) => k.kind);
const PAYS = PAY_OPTIONS.map((p) => p.value);
const whole = (text: string | undefined) => {
  const n = Number(text);
  return Number.isInteger(n) && n >= 0 ? n : 0;
};

/** Read the params back; null when they don't make a plan (e.g. an old or broken link). */
export function draftFromParams(params: Partial<PurchaseParams>): PurchaseDraft | null {
  const kind = KINDS.find((k) => k === params.kind);
  const pay = PAYS.find((p) => p === params.pay);
  const price = whole(params.price);
  if (!kind || !pay || price <= 0 || !params.name || !/^\d{4}-\d{2}$/.test(params.month ?? '')) {
    return null;
  }
  return {
    name: params.name,
    month: params.month as MonthKey,
    plan: {
      kind,
      pay,
      priceCents: price,
      downPaymentCents: whole(params.down),
      rateBps: whole(params.rate),
      termMonths: whole(params.term),
      runningCents: whole(params.running),
    },
  };
}
