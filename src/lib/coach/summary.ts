import { formatMoney } from '@/lib/money/format';
import { formatMonth, monthsBetween } from '@/lib/money/dates';
import { moneyLeft, spending } from '@/lib/money/summary';
import type { Cents, DateKey, MonthKey, MonthSummary } from '@/types';

import { COACH_SUMMARY_MAX_CHARS } from './constants';

// The plain-text month summary Coach answers from (design: MonthFin-Coach-workflow.pdf).
// Built on the phone from the household's totals and sent to the askCoach Cloud Function only
// after the person agreed in "Meet Coach". It holds totals and names of categories, debts,
// savings and goals only: never single entries, notes, people's names or emails.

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
  monthlyCents: Cents;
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
  /** Up to the last 3 finished months that have entries, newest first. */
  pastMonths: CoachPastMonth[];
  /** The saved payoff plan, if any: "Snowball, +$200 a month, debt-free May 2028". */
  debtPlan?: string | null;
}

/** Most of each list that goes in before trimming for length. */
const MAX_ITEMS = { categories: 12, debts: 8, savings: 6, goals: 6 };
/** Names are typed by people; keep them short so one can't crowd out the numbers. */
const MAX_NAME = 30;

const money = (cents: Cents) => formatMoney(cents, { whole: true });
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

function debtLine(d: CoachDebt): string {
  const rate = d.apr ? ` at ${d.apr}%` : '';
  const pays = d.monthlyCents > 0 ? `, pays ${money(d.monthlyCents)}/mo` : '';
  return `- ${name(d.name)}: ${money(d.balanceCents)}${rate}${pays}`;
}

function goalLine(g: CoachGoal): string {
  const verb = g.type === 'save' ? 'saved' : 'paid off';
  return `- ${name(g.name)}: ${money(g.doneCents)} of ${money(g.targetCents)} ${verb}, by ${formatMonth(g.targetMonth, 'MMM yyyy')}`;
}

function pastLine({ month, summary }: CoachPastMonth): string {
  const left = summary.incomeCents - spending(summary);
  return `- ${formatMonth(month, 'MMM yyyy')}: income ${money(summary.incomeCents)}, spending ${money(spending(summary))}, saved ${money(summary.savedCents)}, left over ${money(left)}`;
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
    `MonthFin summary in USD. Today is ${input.today}; ${formatMonth(input.month)} has ${daysLeftInMonth(input.today)} days left, today included.`,
  ];
  if (!totals || totals.entryCount === 0) {
    header.push('This month: nothing logged yet.');
  } else {
    header.push(
      `This month: income ${money(totals.incomeCents)}; spending ${money(spending(totals))} (expenses ${money(totals.spentCents)}, debt payments ${money(totals.debtPaidCents)}); saved ${money(totals.savedCents)}; money left ${formatMoney(moneyLeft(totals))}.`,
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

  const totalDebt = input.debts.reduce((sum, d) => sum + d.balanceCents, 0);
  const totalSaved = input.savings.reduce((sum, s) => sum + s.balanceCents, 0);
  const list = <T>(items: T[], max: number, line: (item: T) => string) => ({
    lines: items.slice(0, max).map(line),
    hidden: Math.max(0, items.length - max),
  });
  const categories = orderCategories(input.categories);
  const sections: Section[] = [
    {
      title: 'Spending by category this month (actual vs plan):',
      ...list(categories, MAX_ITEMS.categories, categoryLine),
    },
    {
      title: `Debts (total ${money(totalDebt)}):`,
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
      title: 'Last finished months:',
      lines: input.pastMonths.slice(0, 3).map(pastLine),
      hidden: 0,
    },
  ];

  // Too long: drop list items, least useful first (categories, goals, savings, debts), one
  // at a time, each counted in "and N more".
  const trimOrder = [0, 3, 2, 1];
  let text = render(header, sections);
  for (const index of trimOrder) {
    const s = sections[index];
    while (text.length > COACH_SUMMARY_MAX_CHARS && s.lines.length > 0) {
      s.lines.pop();
      s.hidden += 1;
      text = render(header, sections);
    }
  }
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
    ? `debt-free ${formatMonth(debtFreeMonth, 'MMM yyyy')} (${monthsBetween(currentMonth, debtFreeMonth)} months)`
    : 'payments do not cover the interest yet';
  return `${strategyName}, ${extra}, ${when}`;
}
