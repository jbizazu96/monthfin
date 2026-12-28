import { loanType, termLabel, type LoanKind } from '@/features/loan/logic';
import {
  addMonthsToKey,
  type AffordLevel,
  decimalMark,
  formatMoney,
  formatMonth,
  loanPayment,
  monthInText,
  monthlyToSave,
  monthsToSave,
} from '@/lib/money';
import type {
  Category,
  Cents,
  MonthKey,
  MonthSummary,
  PurchaseKind,
  PurchasePay,
  PurchasePlan,
  RecurringItem,
} from '@/types';
import { t } from '@/lib/i18n';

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

const KIND_DATA: { kind: PurchaseKind; loanKind: LoanKind; running: boolean }[] = [
  {
    kind: 'car',
    loanKind: 'car',
    running: true,
  },
  {
    kind: 'home',
    loanKind: 'home',
    running: true,
  },
  {
    kind: 'home_repair',
    loanKind: 'personal',
    running: false,
  },
  {
    kind: 'trip',
    loanKind: 'personal',
    running: false,
  },
  {
    kind: 'furniture',
    loanKind: 'personal',
    running: false,
  },
  {
    kind: 'other',
    loanKind: 'other',
    running: true,
  },
];

/** The kinds of purchase, with their words in the app's language. */
export function purchaseKinds(): PurchaseKindOption[] {
  return KIND_DATA.map(({ kind, loanKind, running }) => ({
    kind,
    loanKind,
    label: t(`purchase.${kind}`),
    // "Other" has no name to suggest.
    defaultName: kind === 'other' ? '' : t(`purchase.${kind}Name`),
    runningLabel: running
      ? t(
          kind === 'car'
            ? 'purchase.carRunning'
            : kind === 'home'
              ? 'purchase.homeRunning'
              : 'purchase.otherRunning',
        )
      : null,
  }));
}

export function purchaseKind(kind: PurchaseKind): PurchaseKindOption {
  const kinds = purchaseKinds();
  return kinds.find((k) => k.kind === kind) ?? kinds[kinds.length - 1];
}

export function payOptions(): { value: PurchasePay; label: string }[] {
  return [
    { value: 'cash', label: t('purchase.cash') },
    { value: 'loan', label: t('purchase.loan') },
    { value: 'mix', label: t('purchase.mix') },
  ];
}

/** The suggested yearly rate (percent) and length for a kind's loan, from the Loan calculator. */
export function loanDefaults(kind: PurchaseKind): { apr: number; termMonths: number } {
  const type = loanType(purchaseKind(kind).loanKind);
  return { apr: Number(type.rateExample), termMonths: type.terms[0] };
}

/** The loan lengths offered as chips for a kind, shortest first. */
export function termChoices(kind: PurchaseKind): number[] {
  return [...loanType(purchaseKind(kind).loanKind).terms].sort((a, b) => a - b);
}

/**
 * The rent paid now, to fill in "Rent or mortgage you'll stop paying" for a home: the monthly
 * bill in the rent category (the spending category with the house icon, as onboarding makes
 * it), else that category's plan. Null when there is neither.
 */
export function currentRent(
  categories: Pick<Category, 'id' | 'kind' | 'icon' | 'archived'>[],
  recurring: Pick<RecurringItem, 'template' | 'frequency'>[],
  plan: Record<string, Cents>,
): Cents | null {
  const rent = categories.find((c) => c.kind === 'expense' && !c.archived && c.icon === 'house');
  if (!rent) return null;
  const bill = recurring.find(
    (r) =>
      r.frequency === 'monthly' &&
      r.template.type === 'expense' &&
      r.template.categoryId === rent.id &&
      r.template.amountCents > 0,
  );
  if (bill) return bill.template.amountCents;
  return (plan[rent.id] ?? 0) > 0 ? plan[rent.id] : null;
}

/**
 * How a home's rent changes the verdict, said plainly (Josue's request): the rent stops when
 * they move, so it and the usual money left pay for the new home. Null when no rent stops.
 */
export function freedLine(input: {
  freedCents: Cents;
  availableAfterCents: Cents;
  afterCents: Cents;
  leftAfterCents: Cents;
}): string | null {
  const { freedCents, availableAfterCents, afterCents, leftAfterCents } = input;
  if (freedCents <= 0) return null;
  const money = (c: Cents) => formatMoney(c, { whole: true });
  const start = t('purchase.freedStops', {
    rent: money(freedCents),
    free: money(Math.max(0, availableAfterCents)),
    cost: money(afterCents),
  });
  const end =
    leftAfterCents >= 0
      ? t('purchase.freedSpare', { amount: money(leftAfterCents) })
      : t('purchase.freedShort', { amount: money(-leftAfterCents) });
  return `${start} ${end}`;
}

/**
 * The purchase in a sentence for Coach (its summary doesn't hold the plan): how it's paid, the
 * loan payment, the monthly costs and, for a home, the rent that stops. Empty until a way to pay
 * is picked.
 */
export function purchaseFacts(plan: PurchasePlan | undefined, rateTyped = true): string {
  if (!plan || plan.priceCents <= 0) return '';
  const money = (c: Cents) => formatMoney(c, { whole: true });
  const numbers = purchaseNumbers(plan);
  const parts: string[] = [];
  if (plan.pay === 'cash') parts.push(t('purchase.factCash'));
  if (plan.pay !== 'cash' && plan.termMonths > 0) {
    const loan =
      rateTyped && numbers.paymentCents > 0
        ? t('purchase.factLoan', {
            amount: money(numbers.paymentCents),
            rate: String(plan.rateBps / 100).replace('.', decimalMark()),
            length: termLabel(plan.termMonths),
          })
        : t('purchase.factLoanNoRate', { length: termLabel(plan.termMonths) });
    parts.push(
      plan.pay === 'mix'
        ? t('purchase.factDown', { down: money(numbers.saveCents), loan })
        : t('purchase.factBorrow', { loan }),
    );
  }
  if (plan.runningCents > 0) {
    parts.push(t('purchase.factRun', { amount: money(plan.runningCents) }));
  }
  if ((plan.freedCents ?? 0) > 0) {
    parts.push(t('purchase.factFreed', { amount: money(plan.freedCents ?? 0) }));
  }
  return parts.join(' ');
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
  const what =
    pay === 'mix' ? t('purchase.downPart', { amount: money(saveCents) }) : t('purchase.it');
  const plan =
    saveCents > 0
      ? t('purchase.setAside', {
          amount: money(monthlyCents),
          month: monthInText(startMonth, 'MMMM'),
          what,
        })
      : t('purchase.nothingToSave');
  if (level === 'comfortable') {
    return { badge: t('purchase.comfortable'), title: t('purchase.comfortably'), body: plan };
  }
  if (level === 'doable') {
    return { badge: t('purchase.doable'), title: t('purchase.withPlan'), body: plan };
  }
  const later = betterMonth
    ? t('purchase.worksBetter', { month: formatMonth(betterMonth) })
    : t('purchase.wouldHelp');
  if (share > 1) {
    return {
      badge: t('purchase.tight'),
      title: t('purchase.notYet'),
      body: t('purchase.moreThan', { later }),
    };
  }
  return {
    badge: t('purchase.tight'),
    title: t('purchase.steady'),
    body: t('purchase.most', { later }),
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
  return t('purchase.label', {
    kind: purchaseKind(plan.kind).label,
    month: formatMonth(targetMonth),
  });
}

/** What step 1 passes to steps 2 and 3, as route params (text). */
export interface PurchaseDraft {
  name: string;
  month: MonthKey;
  /** Cash and Mix: the month saving starts (asked on step 1, Josue's rule). */
  start?: MonthKey;
  plan: PurchasePlan;
}

export type PurchaseParams = Record<
  | 'name'
  | 'month'
  | 'start'
  | 'kind'
  | 'price'
  | 'pay'
  | 'down'
  | 'rate'
  | 'term'
  | 'running'
  | 'freed',
  string
>;

/**
 * The month before saving starts, which the saving helpers (`monthsToSave`, `readyMonth`,
 * `savingMilestones`, `firstDoableMonth`) count from: the month before the start month (so the
 * start month itself is saved in), or this month for a plan without one (saving from next
 * month, as before). A start month already past counts from this month.
 */
export function savingBase(draft: Pick<PurchaseDraft, 'start'>, currentMonth: MonthKey): MonthKey {
  if (!draft.start) return currentMonth;
  return addMonthsToKey(draft.start > currentMonth ? draft.start : currentMonth, -1);
}

export function draftToParams(draft: PurchaseDraft): PurchaseParams {
  const { plan } = draft;
  return {
    name: draft.name,
    month: draft.month,
    start: draft.start ?? '',
    kind: plan.kind,
    price: String(plan.priceCents),
    pay: plan.pay,
    down: String(plan.downPaymentCents),
    rate: String(plan.rateBps),
    term: String(plan.termMonths),
    running: String(plan.runningCents),
    freed: String(plan.freedCents ?? 0),
  };
}

const KINDS = KIND_DATA.map((k) => k.kind);
const PAYS: PurchasePay[] = ['cash', 'loan', 'mix'];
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
  const start = /^\d{4}-\d{2}$/.test(params.start ?? '') ? (params.start as MonthKey) : undefined;
  return {
    name: params.name,
    month: params.month as MonthKey,
    ...(start ? { start } : {}),
    plan: {
      kind,
      pay,
      priceCents: price,
      downPaymentCents: whole(params.down),
      rateBps: whole(params.rate),
      termMonths: whole(params.term),
      runningCents: whole(params.running),
      ...(kind === 'home' ? { freedCents: whole(params.freed) } : {}),
    },
  };
}

/** Which Big purchase page asks Coach: step 1, "Can we afford it?" or step 2. */
export type PurchaseStage = 'new' | 'check' | 'plan';

/**
 * Questions for the floating "Ask Coach" button on the Big purchase pages. Coach's summary
 * doesn't hold the purchase being planned, so each question carries it: name, price, month,
 * how it's paid and the monthly saving. Step 1 asks general questions until a price is typed.
 */
export function purchaseQuestions(
  stage: PurchaseStage,
  info: {
    name?: string;
    priceCents?: Cents | null;
    month?: MonthKey;
    pay?: PurchasePay;
    monthlyCents?: Cents;
    /** The whole plan, so Coach gets the loan, costs and a home's rent (`purchaseFacts`). */
    plan?: PurchasePlan;
    rateTyped?: boolean;
  },
): string[] {
  const whole = (cents: Cents) => formatMoney(cents, { whole: true });
  const name = info.name?.trim() || t('purchase.qThis');
  const price = info.priceCents ? whole(info.priceCents) : null;
  const month = info.month ? monthInText(info.month, 'MMMM yyyy') : null;
  if (!price || !month) {
    return [
      t('purchase.qHowPlan'),
      t('purchase.qCashOrLoan'),
      t('purchase.qHowMuchSave'),
      t('purchase.qFundFirst'),
      t('purchase.qHiddenCosts'),
    ];
  }
  const facts = purchaseFacts(info.plan, info.rateTyped ?? true);
  const afford = [t('purchase.qAfford', { name, price, month }), facts].filter(Boolean).join(' ');
  const sooner = t('purchase.qSooner', { name, price });
  const loan =
    info.pay === 'cash'
      ? t('purchase.qCutBack', { name })
      : t('purchase.qLoanOrSave', { name, price });
  if (stage === 'new') {
    return [
      afford,
      t('purchase.qCashOrLoan'),
      t('purchase.qHowMuchSave'),
      t('purchase.qHiddenCosts'),
      t('purchase.qFundFirst'),
    ];
  }
  if (stage === 'check' || !info.monthlyCents) {
    return [
      afford,
      sooner,
      loan,
      t('purchase.qWait', { name }),
      t('purchase.qCheaper', { name, price }),
    ];
  }
  const monthly = whole(info.monthlyCents);
  return [
    t('purchase.qStick', { name, monthly }),
    t('purchase.qCutMonthly', { monthly }),
    t('purchase.qBudgetAfter', { monthly }),
    t('purchase.qOnTrack', { name }),
    t('purchase.qMissMonth', { name }),
  ];
}

/** One line of step 1's live "Your plan" card. */
export interface PreviewLine {
  kind: 'save' | 'loan' | 'rate' | 'run' | 'freed';
  text: string;
}

/**
 * Step 1's live card, as the form is filled in: what to set aside each month (cash, or a mix's
 * down payment), the loan payment (or a nudge to type the rate), and running costs. Empty
 * until there is a price.
 */
export function previewLines(
  plan: PurchasePlan,
  month: MonthKey,
  currentMonth: MonthKey,
  rateTyped: boolean,
  start?: MonthKey,
): PreviewLine[] {
  if (plan.priceCents <= 0) return [];
  const money = (c: Cents) => formatMoney(c, { whole: true });
  const numbers = purchaseNumbers(plan);
  const lines: PreviewLine[] = [];
  if (numbers.saveCents > 0) {
    const monthly = monthlyToSave(
      numbers.saveCents,
      monthsToSave(savingBase({ start }, currentMonth), month),
    );
    lines.push({
      kind: 'save',
      text: t(plan.pay === 'mix' ? 'purchase.previewDown' : 'purchase.previewSave', {
        amount: money(monthly),
        down: money(numbers.saveCents),
      }),
    });
  }
  if (plan.pay !== 'cash') {
    lines.push(
      rateTyped && numbers.paymentCents > 0
        ? {
            kind: 'loan',
            text: t('purchase.previewLoan', {
              amount: money(numbers.paymentCents),
              length: termLabel(plan.termMonths),
            }),
          }
        : { kind: 'rate', text: t('purchase.previewRate') },
    );
  }
  if (plan.runningCents > 0) {
    lines.push({
      kind: 'run',
      text: t('purchase.previewRun', { amount: money(plan.runningCents) }),
    });
  }
  if ((plan.freedCents ?? 0) > 0) {
    lines.push({
      kind: 'freed',
      text: t('purchase.previewFreed', { amount: money(plan.freedCents ?? 0) }),
    });
  }
  return lines;
}
