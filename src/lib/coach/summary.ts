import { format } from 'date-fns';

import { addMonthsToKey, monthsBetween, parseDateKey, parseMonthKey } from '@/lib/money/dates';
import { carried, moneyAvailable, moneyLeft, spending } from '@/lib/money/summary';
import type { Cents, DateKey, MonthKey, MonthSummary } from '@/types';

import { COACH_PAST_MONTHS, COACH_SUMMARY_MAX_CHARS } from './constants';

// The plain-text month summary Coach answers from (design: MonthFin-Coach-workflow.pdf).
// Built on the phone from the household's totals and sent to the askCoach Cloud Function only
// after the person agreed in "Meet Coach". It holds totals and names of categories, debts,
// savings and goals: never people's names or emails. Single entries go in only as the biggest
// entries of categories over their plan: amount and note, no names or dates. Bills not paid yet
// go in with name, amount and due date; paydays to come with their date only (pay changes, and
// paycheck names hold people's names). Always in English (it is read by Claude, not people, and
// askCoach finds the chart amounts by their "$1,234" form), whatever the app's language.

export interface CoachCategory {
  name: string;
  actualCents: Cents;
  plannedCents: Cents;
}

export interface CoachDebt {
  name: string;
  balanceCents: Cents;
  /** Interest rate in percent, e.g. 4.9. */
  apr?: number;
  /** The set payment: its repeating payment, else its minimum. */
  monthlyCents: Cents;
  /** Average really paid over the last 3 finished months; null before a finished month. */
  paidCents?: Cents | null;
  /** 0 to 100. */
  paidOffPercent?: number;
  /** Debt-free month as Activity shows it (at the real pace); null when it never gets there. */
  debtFreeMonth?: MonthKey | null;
}

/** One step of the saved payoff plan (`planSteps`). */
export interface CoachPlanStep {
  /** null for the first step ("now"). */
  from: MonthKey | null;
  to: MonthKey;
  months: number;
  focus: { name: string; cents: Cents };
  others: { name: string; cents: Cents }[];
  paidOff: string[];
}

export interface CoachSaving {
  name: string;
  balanceCents: Cents;
}

export interface CoachGoal {
  name: string;
  type: 'save' | 'pay_off';
  doneCents: Cents;
  targetCents: Cents;
  targetMonth: MonthKey;
  /** Savings goals that start saving in a later month. */
  startMonth?: MonthKey;
  /** Savings goals: this month's amount and what went in so far. */
  monthDueCents?: Cents;
  monthAddedCents?: Cents;
}

/** One expense of this month (the biggest of over-plan categories go in, with their note). */
export interface CoachEntry {
  categoryName: string;
  amountCents: Cents;
  note?: string;
}

/** A bill or repeating payment of this month not paid yet (late ones included). */
export interface CoachBill {
  name: string;
  date: DateKey;
  amountCents: Cents;
  late: boolean;
}

/** Bills and paydays still to come this month. */
export interface CoachComing {
  bills: CoachBill[];
  /** Paydays from today to the month's end (dates only). */
  paydays: DateKey[];
}

/** A spending category that moved in the last finished month (Trends' "Biggest changes"). */
export interface CoachChange {
  name: string;
  month: MonthKey;
  lastCents: Cents;
  usualCents: Cents;
}

/** Activity's Calendar and Trends, in a few facts (each left out while it isn't known). */
export interface CoachPatterns {
  /** Days with nothing spent this month so far, and in the whole last month (null: not tracked). */
  noSpend?: { days: number; lastMonthDays: number | null };
  /** The weekday holding most of the everyday spending (0 = Sunday), or null when none does. */
  weekday?: { day: number; share: number } | null;
  changes?: CoachChange[];
  /** Pay every 2 weeks (3 paydays) or weekly (5): the months ahead with an extra payday. */
  extraPaydays?: { count: number; months: MonthKey[] }[];
}

export interface CoachPastMonth {
  month: MonthKey;
  summary: MonthSummary;
}

export interface CoachSummaryInput {
  today: DateKey;
  month: MonthKey;
  /** This month's totals; null before the first entry. */
  totals: MonthSummary | null;
  /** Spending categories with this month's actual and plan. */
  categories: CoachCategory[];
  debts: CoachDebt[];
  savings: CoachSaving[];
  goals: CoachGoal[];
  /**
   * Finished months that have entries, newest first: every one with MonthFin Pro, the last 11
   * (MonthFin Essential's 12 months of history) otherwise.
   */
  pastMonths: CoachPastMonth[];
  /** Spending category names by id, for each year's top categories (left out: no names). */
  categoryNames?: Record<string, string>;
  /** The saved payoff plan, if any: "Snowball, +$200 a month, debt-free May 2028". */
  debtPlan?: string | null;
  /** The saved plan as steps to follow (left out without a plan). */
  debtPlanSteps?: CoachPlanStep[];
  /** When every debt is paid off at what's really paid (Activity's "Debt-free by"). */
  debtFreeMonth?: MonthKey | null;
  /**
   * This month's expenses (left out while they aren't known). Only the biggest ones in
   * over-plan categories are used.
   */
  entries?: CoachEntry[];
  /** Bills not paid yet and paydays to come (left out while they aren't known). */
  coming?: CoachComing;
  patterns?: CoachPatterns;
}

/** Most of each list that goes in before trimming for length. */
const MAX_ITEMS = {
  categories: 12,
  debts: 8,
  savings: 6,
  goals: 6,
  entries: 9,
  bills: 10,
  steps: 6,
};
/** With notes on: the biggest entries of each over-plan category. */
const ENTRIES_PER_CATEGORY = 3;
/** Notes are typed by people; keep them short. */
const MAX_NOTE = 40;
/** Names are typed by people; keep them short so one can't crowd out the numbers. */
const MAX_NAME = 30;

// English always: not the app's formatters, which follow its language.
const usd = {
  full: new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }),
  whole: new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }),
};
const dollars = (cents: Cents, set: Intl.NumberFormat) => {
  const shown = Math.round(cents / (set === usd.whole ? 100 : 1));
  return set.format(shown === 0 ? 0 : cents / 100);
};
const money = (cents: Cents) => dollars(cents, usd.whole);
const exactMoney = (cents: Cents) => dollars(cents, usd.full);
/** "December 2026", "Dec 2026" (date-fns without a locale is English). */
const monthName = (month: MonthKey, pattern = 'MMMM yyyy') => format(parseMonthKey(month), pattern);
const dayName = (date: DateKey) => format(parseDateKey(date), 'MMM d');
const name = (text: string) => {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > MAX_NAME ? `${clean.slice(0, MAX_NAME - 1)}…` : clean;
};

/** Days left in the month after today, today included. */
export function daysLeftInMonth(today: DateKey): number {
  const [year, month, day] = today.split('-').map(Number);
  const lastDay = new Date(year, month, 0).getDate();
  return lastDay - day + 1;
}

function categoryLine(c: CoachCategory): string {
  const label = `- ${name(c.name)}: ${money(c.actualCents)}`;
  if (c.plannedCents <= 0) return `${label} (no plan)`;
  const over = c.actualCents - c.plannedCents;
  if (over > 0) return `${label} of ${money(c.plannedCents)} plan (${money(over)} over)`;
  return `${label} of ${money(c.plannedCents)} plan`;
}

function entryLine(e: CoachEntry): string {
  const note = (e.note ?? '').replace(/\s+/g, ' ').replace(/"/g, "'").trim();
  const shown = note.length > MAX_NOTE ? `${note.slice(0, MAX_NOTE - 1)}…` : note;
  return `- ${name(e.categoryName)}: ${money(e.amountCents)} ${shown ? `"${shown}"` : '(no note)'}`;
}

/** The biggest entries of each over-plan category, most over category first. */
function notableEntries(categories: CoachCategory[], entries: CoachEntry[]): CoachEntry[] {
  const over = categories.filter((c) => c.plannedCents > 0 && c.actualCents > c.plannedCents);
  return over.flatMap((c) =>
    entries
      .filter((e) => e.categoryName === c.name)
      .sort((a, b) => b.amountCents - a.amountCents)
      .slice(0, ENTRIES_PER_CATEGORY),
  );
}

function billLine(b: CoachBill): string {
  return `- ${dayName(b.date)}${b.late ? ' (late)' : ''}: ${name(b.name)} ${money(b.amountCents)}`;
}

/** What is still to come this month, for the header. */
function comingLines(coming: CoachComing, totals: MonthSummary | null): string[] {
  const lines: string[] = [];
  const paydays = coming.paydays.map(dayName).join(', ');
  lines.push(
    paydays
      ? `Paydays still to come this month: ${paydays} (no amount: pay changes).`
      : 'Paydays still to come this month: none.',
  );
  if (coming.bills.length === 0) {
    lines.push('Bills not paid yet this month: none.');
  } else if (totals && totals.entryCount > 0) {
    const due = coming.bills.reduce((sum, b) => sum + b.amountCents, 0);
    lines.push(
      `Money left after the bills not paid yet: ${exactMoney(moneyAvailable(totals) - due)} (paydays to come not counted).`,
    );
  }
  return lines;
}

const WEEKDAYS = [
  'Sundays',
  'Mondays',
  'Tuesdays',
  'Wednesdays',
  'Thursdays',
  'Fridays',
  'Saturdays',
];

function patternLines(p: CoachPatterns, month: MonthKey): string[] {
  const lines: string[] = [];
  if (p.noSpend) {
    const last =
      p.noSpend.lastMonthDays === null
        ? ''
        : ` (${p.noSpend.lastMonthDays} in all of ${monthName(addMonthsToKey(month, -1), 'MMM yyyy')})`;
    lines.push(`- Days with nothing spent this month so far: ${p.noSpend.days}${last}.`);
  }
  if (p.weekday !== undefined) {
    lines.push(
      p.weekday
        ? `- Weekday pattern (everyday spending, this month and the 2 before): ${WEEKDAYS[p.weekday.day]} hold ${Math.round(p.weekday.share * 100)}%.`
        : '- Weekday pattern: no weekday stands out (or too few entries yet).',
    );
  }
  if (p.changes) {
    if (p.changes.length === 0) {
      lines.push('- Biggest changes in the last finished month: none worth noting.');
    } else {
      const when = monthName(p.changes[0]!.month, 'MMM yyyy');
      const parts = p.changes.map((c) => {
        const diff = c.lastCents - c.usualCents;
        return `${name(c.name)} ${money(c.lastCents)} vs usual ${money(c.usualCents)} (${money(Math.abs(diff))} ${diff < 0 ? 'less' : 'more'})`;
      });
      lines.push(
        `- Biggest changes in ${when} against the usual (average of up to 3 months before): ${parts.join('; ')}.`,
      );
    }
  }
  if (p.extraPaydays) {
    if (p.extraPaydays.length === 0) {
      lines.push('- Months with an extra payday: none (no paycheck every week or every 2 weeks).');
    } else {
      for (const e of p.extraPaydays) {
        const kind = e.count === 3 ? 'every 2 weeks, 3' : 'weekly, 5';
        lines.push(
          `- A paycheck paid ${kind} paydays in: ${e.months.map((m) => monthName(m, 'MMM yyyy')).join(', ')} (this month and the next 11).`,
        );
      }
    }
  }
  return lines;
}

function debtLine(d: CoachDebt): string {
  const parts = [`${money(d.balanceCents)}${d.apr ? ` at ${d.apr}%` : ''}`];
  parts.push(d.monthlyCents > 0 ? `set ${money(d.monthlyCents)}/mo` : 'no set payment');
  if (d.paidCents !== undefined) {
    parts.push(
      d.paidCents === null
        ? 'really paid: no finished month yet'
        : `really paid ${money(d.paidCents)}/mo`,
    );
  }
  if (d.paidOffPercent !== undefined) parts.push(`${d.paidOffPercent}% paid off`);
  if (d.debtFreeMonth !== undefined) {
    parts.push(
      d.debtFreeMonth
        ? `debt-free ${monthName(d.debtFreeMonth, 'MMM yyyy')}`
        : d.paidCents === 0
          ? 'no debt-free date: nothing paid in the last 3 months (logging payments brings it back)'
          : 'no debt-free date at this pace',
    );
  }
  return `- ${name(d.name)}: ${parts.join(', ')}`;
}

/**
 * "Now vs the plan's step 1: Credit card: plan $230/mo, really paid $30/mo; ..." so Coach
 * doesn't have to work out whether they follow the plan. null when nothing to compare.
 */
function planCheckLine(step: CoachPlanStep, debts: CoachDebt[]): string | null {
  const parts = [step.focus, ...step.others].flatMap((p) => {
    const paid = debts.find((d) => d.name === p.name)?.paidCents;
    return typeof paid === 'number'
      ? [`${name(p.name)}: plan ${money(p.cents)}/mo, really paid ${money(paid)}/mo`]
      : [];
  });
  if (parts.length === 0) return null;
  const follows = [step.focus, ...step.others].every(
    (p) => debts.find((d) => d.name === p.name)?.paidCents === p.cents,
  );
  return `- Now vs the plan's step 1: ${parts.join('; ')} (${follows ? 'they follow the plan' : 'not following the plan yet'})`;
}

function stepLine(step: CoachPlanStep, index: number): string {
  const to = monthName(step.to, 'MMM yyyy');
  const when = step.from === null ? `now to ${to}` : `${monthName(step.from, 'MMM yyyy')} to ${to}`;
  const pay = [
    `${money(step.focus.cents)}/mo on ${name(step.focus.name)}`,
    ...step.others.map((o) => `keep ${money(o.cents)}/mo on ${name(o.name)}`),
  ];
  // Every step ends with at least one debt paid off.
  const done = `; ${step.paidOff.map(name).join(' and ')} paid off ${to}`;
  return `- Step ${index + 1}, ${when} (${step.months} months): ${pay.join('; ')}${done}`;
}

function goalLine(g: CoachGoal): string {
  const verb = g.type === 'save' ? 'saved' : 'paid off';
  const month =
    g.monthDueCents && g.monthDueCents > 0
      ? `; this month needs ${money(g.monthDueCents)}, ${money(g.monthAddedCents ?? 0)} added${(g.monthAddedCents ?? 0) >= g.monthDueCents ? ' (done for this month)' : ''}`
      : '';
  const start = g.startMonth ? `; saving starts ${monthName(g.startMonth, 'MMM yyyy')}` : '';
  return `- ${name(g.name)}: ${money(g.doneCents)} of ${money(g.targetCents)} ${verb}, by ${monthName(g.targetMonth, 'MMM yyyy')}${start}${month}`;
}

/** How many spending categories each year line names. */
const YEAR_TOP_CATEGORIES = 5;

/** Calendar-year totals from every month logged (this year includes this month so far). */
export function yearLines(
  pastMonths: CoachPastMonth[],
  month: MonthKey,
  totals: MonthSummary | null,
  names: Record<string, string> = {},
): string[] {
  const all = [...pastMonths];
  if (totals && totals.entryCount > 0) all.push({ month, summary: totals });
  const years = [...new Set(all.map((item) => item.month.slice(0, 4)))].sort((a, b) =>
    b.localeCompare(a),
  );
  return years.map((year) => {
    const list = all.filter((item) => item.month.startsWith(year));
    const sum = (pick: (m: MonthSummary) => number) =>
      list.reduce((total, item) => total + pick(item.summary), 0);
    const income = sum((m) => m.incomeCents);
    const spent = sum((m) => m.spentCents);
    const debtPaid = sum((m) => m.debtPaidCents);
    const saved = sum((m) => m.savedCents);
    const byCategory: Record<string, number> = {};
    for (const item of list)
      for (const [id, cents] of Object.entries(item.summary.byCategory))
        if (names[id]) byCategory[id] = (byCategory[id] ?? 0) + cents;
    const top = Object.entries(byCategory)
      .filter(([, cents]) => cents > 0)
      .sort(([, a], [, b]) => b - a)
      .slice(0, YEAR_TOP_CATEGORIES)
      .map(([id, cents]) => `${name(names[id])} ${money(cents)}`);
    const current = year === month.slice(0, 4);
    const label = `${year} (${list.length} ${list.length === 1 ? 'month' : 'months'} logged${current ? ', so far' : ''})`;
    return `- ${label}: income ${money(income)}, spending ${money(spent + debtPaid)} (expenses ${money(spent)}, debt payments ${money(debtPaid)}), saved ${money(saved)}, left over ${money(income - spent - debtPaid)}${top.length > 0 ? `; most spent on ${top.join(', ')}` : ''}`;
  });
}

function pastLine({ month, summary }: CoachPastMonth): string {
  const left = summary.incomeCents - spending(summary);
  return `- ${monthName(month, 'MMM yyyy')}: income ${money(summary.incomeCents)}, spending ${money(spending(summary))}, saved ${money(summary.savedCents)}, left over ${money(left)}`;
}

/** Over-plan categories first (most over first), then the biggest spending. */
function orderCategories(categories: CoachCategory[]): CoachCategory[] {
  const over = (c: CoachCategory) =>
    c.plannedCents > 0 ? Math.max(0, c.actualCents - c.plannedCents) : 0;
  return categories
    .filter((c) => c.actualCents > 0 || c.plannedCents > 0)
    .sort((a, b) => over(b) - over(a) || b.actualCents - a.actualCents);
}

interface Section {
  title: string;
  lines: string[];
  /** How many items were left out (said once at the end of the section). */
  hidden: number;
}

function render(header: string[], sections: Section[]): string {
  const parts = [...header];
  for (const s of sections) {
    if (s.lines.length === 0 && s.hidden === 0) continue;
    parts.push(s.title, ...s.lines);
    if (s.hidden > 0) parts.push(`- and ${s.hidden} more`);
  }
  return parts.join('\n');
}

/** Build the summary text, at most `COACH_SUMMARY_MAX_CHARS` characters. */
export function buildCoachSummary(input: CoachSummaryInput): string {
  const { totals } = input;
  const header = [
    `MonthFin summary in USD. Today is ${input.today}; ${monthName(input.month)} has ${daysLeftInMonth(input.today)} days left, today included.`,
  ];
  if (!totals || totals.entryCount === 0) {
    header.push('This month: nothing logged yet.');
  } else {
    header.push(
      `This month: income ${money(totals.incomeCents)}; spending ${money(spending(totals))} (expenses ${money(totals.spentCents)}, debt payments ${money(totals.debtPaidCents)}); saved ${money(totals.savedCents)}; money left ${exactMoney(moneyLeft(totals))}.`,
    );
    if (carried(totals) > 0)
      header.push(
        `Carried over from last month: ${money(carried(totals))} (money left last month, not income); money available this month: ${exactMoney(moneyAvailable(totals))}.`,
      );
    if (totals.newDebtCents > 0)
      header.push(`New debt taken this month: ${money(totals.newDebtCents)}.`);
  }
  const planned = input.categories.some((c) => c.plannedCents > 0);
  if (!planned) header.push('No spending plan is set for this month.');
  if (input.pastMonths.length === 0) header.push('No finished month with entries yet.');
  if (input.debtPlan) header.push(`Debt payoff plan: ${input.debtPlan}.`);
  if (input.debts.length === 0) header.push('Debts: none.');
  if (input.savings.length === 0) header.push('Savings: none yet.');
  if (input.coming) header.push(...comingLines(input.coming, totals));
  const categories = orderCategories(input.categories);
  const notable = input.entries ? notableEntries(categories, input.entries) : [];
  if (!input.entries) {
    header.push('Entry notes: not included.');
  } else if (notable.length === 0) {
    header.push('Entry notes: shared, but no category is over its plan this month.');
  }

  const totalDebt = input.debts.reduce((sum, d) => sum + d.balanceCents, 0);
  const allFree =
    input.debtFreeMonth === undefined
      ? ''
      : input.debtFreeMonth
        ? `; all paid off by ${monthName(input.debtFreeMonth, 'MMM yyyy')} at what's really paid`
        : '; no all-paid-off date at what is really paid';
  // Says what the parts of each debt line are, once, so the lines stay short.
  const debtKey =
    input.debts.some((d) => d.paidCents !== undefined) &&
    '; each: balance, rate, set monthly payment, average really paid over the last 3 finished months, share paid off, debt-free month at that real pace (as Activity shows it)';
  const totalSaved = input.savings.reduce((sum, s) => sum + s.balanceCents, 0);
  const list = <T>(items: T[], max: number, line: (item: T) => string) => ({
    lines: items.slice(0, max).map(line),
    hidden: Math.max(0, items.length - max),
  });
  const sections: Section[] = [
    {
      title: 'Spending by category this month (actual vs plan):',
      ...list(categories, MAX_ITEMS.categories, categoryLine),
    },
    {
      title: `Debts (total ${money(totalDebt)}${allFree}${debtKey || ''}):`,
      ...list(input.debts, MAX_ITEMS.debts, debtLine),
    },
    {
      title: `Savings (total ${money(totalSaved)}):`,
      ...list(
        input.savings,
        MAX_ITEMS.savings,
        (s) => `- ${name(s.name)}: ${money(s.balanceCents)}`,
      ),
    },
    { title: 'Goals:', ...list(input.goals, MAX_ITEMS.goals, goalLine) },
    {
      title: `Bills not paid yet this month (total ${money((input.coming?.bills ?? []).reduce((sum, b) => sum + b.amountCents, 0))}, due date, name, usual amount):`,
      ...list(
        [...(input.coming?.bills ?? [])].sort((a, b) => a.date.localeCompare(b.date)),
        MAX_ITEMS.bills,
        billLine,
      ),
    },
    {
      title: "Patterns (from Activity's Calendar and Trends):",
      lines: input.patterns ? patternLines(input.patterns, input.month) : [],
      hidden: 0,
    },
    {
      title: 'Finished months logged, newest first (income, spending, saved, left over):',
      lines: input.pastMonths.map(pastLine),
      hidden: 0,
    },
    {
      title:
        'Biggest entries in categories over plan this month (amount and note, typed by the household):',
      ...list(notable, MAX_ITEMS.entries, entryLine),
    },
    {
      title:
        'Debt payoff plan steps (the same total every month; when a debt is paid off, its money moves to the next):',
      lines: [
        ...(input.debtPlanSteps?.[0]
          ? [planCheckLine(input.debtPlanSteps[0], input.debts)].filter((l) => l !== null)
          : []),
        ...(input.debtPlanSteps ?? []).slice(0, MAX_ITEMS.steps).map(stepLine),
      ],
      hidden: Math.max(0, (input.debtPlanSteps ?? []).length - MAX_ITEMS.steps),
    },
  ];

  const at = (title: string) => sections.findIndex((s) => s.title.startsWith(title));
  // Every year in totals, so years can be compared even when old months are trimmed below.
  if (input.pastMonths.length > 0) {
    sections.splice(6, 0, {
      title: 'Years (calendar-year totals of every month logged; the most spent-on categories):',
      lines: yearLines(input.pastMonths, input.month, totals, input.categoryNames),
      hidden: 0,
    });
  }
  const past = sections[at('Finished months logged')];

  // Too long: drop list items, least useful first (entries, patterns, plan steps, categories,
  // goals, bills, savings, debts), one at a time, each counted in "and N more".
  const trimOrder = [
    at('Biggest entries'),
    at('Patterns'),
    at('Debt payoff plan steps'),
    at('Spending by category'),
    at('Goals'),
    at('Bills not paid'),
    at('Savings'),
    at('Debts'),
  ];
  let text = render(header, sections);
  const trimPast = (keep: number) => {
    while (text.length > COACH_SUMMARY_MAX_CHARS && past.lines.length > keep) {
      past.lines.pop();
      if (past.hidden === 0) past.title = past.title.replace(':', ' (older months: see Years):');
      past.hidden += 1;
      text = render(header, sections);
    }
  };
  // Months older than the last 12 go first (oldest first); the year totals keep them.
  trimPast(COACH_PAST_MONTHS.keep);
  for (const index of trimOrder) {
    const s = sections[index];
    while (text.length > COACH_SUMMARY_MAX_CHARS && s.lines.length > 0) {
      s.lines.pop();
      s.hidden += 1;
      text = render(header, sections);
    }
  }
  trimPast(COACH_PAST_MONTHS.min);
  return text.length > COACH_SUMMARY_MAX_CHARS
    ? `${text.slice(0, COACH_SUMMARY_MAX_CHARS - 1)}…`
    : text;
}

/** "Snowball, +$200 a month, debt-free May 2028" for the summary. */
export function debtPlanLine(
  strategyName: string,
  extraCents: Cents,
  debtFreeMonth: MonthKey | null,
  currentMonth: MonthKey,
): string {
  const extra = extraCents > 0 ? `+${money(extraCents)} a month` : 'no extra';
  const when = debtFreeMonth
    ? `debt-free ${monthName(debtFreeMonth, 'MMM yyyy')} (${monthsBetween(currentMonth, debtFreeMonth)} months)`
    : 'payments do not cover the interest yet';
  return `${strategyName}, ${extra}, ${when}`;
}
