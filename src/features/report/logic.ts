import { budgetColors } from '@/features/activity/logic';
import { currentLanguage, t } from '@/lib/i18n';
import {
  categoryStatus,
  formatDate,
  formatMoney,
  formatMonth,
  moneyAvailable,
  parseDateKey,
} from '@/lib/money';
import { colors } from '@/theme';
import type { Category, Cents, DateKey, Entry, MonthKey, MonthSummary } from '@/types';

/**
 * MonthFin Pro: the PDF monthly report. Everything here is plain data and text, so it can be
 * tested without a phone; `shareMonthReport` turns the HTML into a PDF and opens the share sheet.
 * The file is made on the phone and nothing is uploaded unless the person sends it somewhere.
 */

/** How many of the month's biggest expenses the report lists. */
export const REPORT_TOP_EXPENSES = 5;

export interface ReportCategoryLine {
  name: string;
  plannedCents: Cents;
  spentCents: Cents;
  /** over: more than the plan (red), at: exactly the plan (green), under: below it, none: no plan. */
  state: 'over' | 'at' | 'under' | 'none';
}

export interface ReportExpense {
  date: DateKey;
  category: string;
  note: string;
  amountCents: Cents;
}

export interface ReportDebt {
  name: string;
  leftCents: Cents;
  debtFreeMonth: MonthKey | null;
}

export interface ReportGoal {
  name: string;
  doneCents: Cents;
  targetCents: Cents;
  /** Savings goal or debt to pay off. */
  kind: 'save' | 'pay_off';
}

export interface MonthReport {
  month: MonthKey;
  householdName: string;
  /** The day the report was made. */
  madeOn: DateKey;
  incomeCents: Cents;
  spentCents: Cents;
  debtPaidCents: Cents;
  savedCents: Cents;
  leftCents: Cents;
  /** Money left the month before, when that month has entries. */
  previousLeftCents: Cents | null;
  plannedTotalCents: Cents;
  categories: ReportCategoryLine[];
  income: { name: string; amountCents: Cents }[];
  topExpenses: ReportExpense[];
  debts: ReportDebt[];
  goals: ReportGoal[];
}

export interface MonthReportInput {
  month: MonthKey;
  householdName: string;
  madeOn: DateKey;
  summary: MonthSummary | undefined;
  previous: MonthSummary | undefined;
  categories: Pick<Category, 'id' | 'name' | 'kind'>[];
  planned: Record<string, Cents>;
  entries: Pick<Entry, 'type' | 'amountCents' | 'date' | 'categoryId' | 'note'>[];
  debts: ReportDebt[];
  goals: ReportGoal[];
}

const EMPTY: MonthSummary = {
  incomeCents: 0,
  spentCents: 0,
  savedCents: 0,
  debtPaidCents: 0,
  newDebtCents: 0,
  byCategory: {},
  entryCount: 0,
};

/** Gathers what the report shows, in the household's category order. */
export function buildMonthReport(input: MonthReportInput): MonthReport {
  const summary = input.summary ?? EMPTY;
  const names = new Map(input.categories.map((c) => [c.id, c.name]));
  const categories = input.categories
    .filter((c) => c.kind === 'expense')
    .map((c) => {
      const status = categoryStatus(input.planned[c.id] ?? 0, summary.byCategory[c.id] ?? 0);
      return {
        name: c.name,
        plannedCents: status.plannedCents,
        spentCents: status.actualCents,
        state: lineState(status.plannedCents, status.actualCents),
      };
    })
    .filter((line) => line.plannedCents > 0 || line.spentCents > 0);
  const income = input.categories
    .filter((c) => c.kind === 'income' && (summary.byCategory[c.id] ?? 0) > 0)
    .map((c) => ({ name: c.name, amountCents: summary.byCategory[c.id] }));
  const topExpenses = input.entries
    .filter((e) => e.type === 'expense')
    .sort((a, b) => b.amountCents - a.amountCents || b.date.localeCompare(a.date))
    .slice(0, REPORT_TOP_EXPENSES)
    .map((e) => ({
      date: e.date,
      category: (e.categoryId && names.get(e.categoryId)) || t('report.other'),
      note: e.note ?? '',
      amountCents: e.amountCents,
    }));
  const previous = input.previous && input.previous.entryCount > 0 ? input.previous : null;
  return {
    month: input.month,
    householdName: input.householdName,
    madeOn: input.madeOn,
    incomeCents: summary.incomeCents,
    spentCents: summary.spentCents,
    debtPaidCents: summary.debtPaidCents,
    savedCents: summary.savedCents,
    // Like Activity's month card: carried-over money counts in what's left.
    leftCents: moneyAvailable(summary),
    previousLeftCents: previous ? moneyAvailable(previous) : null,
    plannedTotalCents: categories.reduce((sum, line) => sum + line.plannedCents, 0),
    categories,
    income,
    topExpenses,
    debts: input.debts,
    goals: input.goals,
  };
}

function lineState(planned: Cents, spent: Cents): ReportCategoryLine['state'] {
  if (planned <= 0) return 'none';
  const bar = budgetColors({ plannedCents: planned, actualCents: spent }).bar;
  return bar === 'over' ? 'over' : bar === 'evergreen' ? 'at' : 'under';
}

/** "MonthFin December 2026.pdf" */
export function reportFileName(month: MonthKey): string {
  return t('report.fileName', { month: formatMonth(month) });
}

/** Makes text safe to put inside HTML (names and notes are typed by people). */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const money = (cents: Cents) => escapeHtml(formatMoney(cents, { whole: true }));
const day = (date: DateKey) => formatDate(parseDateKey(date), t('dates.monthDay'));

/** One short sentence about the month, never a scolding one. */
export function reportHeadline(report: MonthReport): string {
  const over = report.categories.filter((c) => c.state === 'over').length;
  const planned = report.categories.filter((c) => c.state !== 'none').length;
  const left =
    report.leftCents >= 0
      ? t('report.kept', { amount: formatMoney(report.leftCents, { whole: true }) })
      : t('report.spentMore', { amount: formatMoney(-report.leftCents, { whole: true }) });
  if (planned === 0) return left;
  if (over === 0) return t('report.allWithin', { left });
  return t('report.someWithin', { left, within: planned - over, planned });
}

const STATE_COLOR: Record<ReportCategoryLine['state'], string> = {
  over: colors.overBar,
  at: colors.evergreen,
  under: colors.harvest,
  none: colors.track,
};

function categoryRow(line: ReportCategoryLine): string {
  const share = line.plannedCents > 0 ? Math.min(1, line.spentCents / line.plannedCents) : 0;
  const amountColor =
    line.state === 'over' ? colors.overInk : line.state === 'at' ? colors.evergreen : colors.ink;
  const note =
    line.state === 'none'
      ? t('report.noPlan')
      : line.state === 'over'
        ? t('report.over', { amount: money(line.spentCents - line.plannedCents) })
        : t('report.of', { amount: money(line.plannedCents) });
  const bar =
    line.state === 'none'
      ? ''
      : `<div class="track"><div class="fill" style="width:${Math.round(share * 100)}%;background:${STATE_COLOR[line.state]}"></div></div>`;
  return `<tr><td><div class="name">${escapeHtml(line.name)}</div>${bar}</td>
<td class="num" style="color:${amountColor}">${money(line.spentCents)}</td>
<td class="num muted${line.state === 'over' ? ' over' : ''}">${note}</td></tr>`;
}

/** The whole report as one HTML page, styled like the app (US Letter). */
export function monthReportHtml(report: MonthReport): string {
  const monthName = escapeHtml(formatMonth(report.month));
  const leftColor = report.leftCents >= 0 ? colors.evergreen : colors.overInk;
  const previous =
    report.previousLeftCents === null
      ? ''
      : `<div class="small">${t('report.lastMonth', { amount: money(report.previousLeftCents) })}</div>`;
  const sections: string[] = [];
  // Debts and goals show today's balances; for an earlier month, say so.
  const earlier = report.madeOn.slice(0, 7) !== report.month;

  sections.push(`<h2>${t('report.byCategory')}</h2>
${
  report.categories.length === 0
    ? `<p class="muted">${t('report.noSpending')}</p>`
    : `<table>${report.categories.map(categoryRow).join('')}
<tr class="total"><td>${t('report.total')}</td><td class="num">${money(report.spentCents)}</td><td class="num muted">${
        report.plannedTotalCents > 0
          ? t('report.of', { amount: money(report.plannedTotalCents) })
          : ''
      }</td></tr></table>`
}`);

  if (report.income.length > 0) {
    sections.push(
      `<h2>${t('report.moneyIn')}</h2><table>${report.income
        .map(
          (i) =>
            `<tr><td class="name">${escapeHtml(i.name)}</td><td class="num">${money(i.amountCents)}</td></tr>`,
        )
        .join('')}</table>`,
    );
  }

  if (report.topExpenses.length > 0) {
    sections.push(
      `<h2>${t('report.biggest')}</h2><table>${report.topExpenses
        .map(
          (e) => `<tr><td class="date">${escapeHtml(day(e.date))}</td>
<td><div class="name">${escapeHtml(e.note || e.category)}</div><div class="small">${escapeHtml(e.category)}</div></td>
<td class="num">${money(e.amountCents)}</td></tr>`,
        )
        .join('')}</table>`,
    );
  }

  if (report.debts.length > 0) {
    const total = report.debts.reduce((sum, d) => sum + d.leftCents, 0);
    sections.push(`<h2>${earlier ? t('report.debtsToday') : t('report.debts')}</h2><table>${report.debts
      .map(
        (d) =>
          `<tr><td><div class="name">${escapeHtml(d.name)}</div><div class="small">${
            d.leftCents === 0
              ? t('report.paidOff')
              : d.debtFreeMonth
                ? t('report.paidOffBy', { month: escapeHtml(formatMonth(d.debtFreeMonth)) })
                : t('report.payoffNotYet')
          }</div></td><td class="num">${t('report.left', { amount: money(d.leftCents) })}</td></tr>`,
      )
      .join('')}
<tr class="total"><td>${t('report.totalLeft', { amount: money(report.debtPaidCents) })}</td><td class="num">${money(total)}</td></tr></table>`);
  }

  if (report.goals.length > 0) {
    sections.push(
      `<h2>${earlier ? t('report.goalsToday') : t('report.goals')}</h2><table>${report.goals
        .map((g) => {
          const share = g.targetCents > 0 ? Math.min(1, g.doneCents / g.targetCents) : 0;
          return `<tr><td><div class="name">${escapeHtml(g.name)}</div>
<div class="track"><div class="fill" style="width:${Math.round(share * 100)}%;background:${colors.evergreen}"></div></div></td>
<td class="num">${t(g.kind === 'save' ? 'report.saved' : 'report.paid', { amount: money(g.doneCents) })}</td><td class="num muted">${t('report.of', { amount: money(g.targetCents) })}</td></tr>`;
        })
        .join('')}</table>`,
    );
  }

  return `<!DOCTYPE html><html lang="${currentLanguage()}"><head><meta charset="utf-8">
<title>MonthFin ${monthName}</title>
<style>
@page { margin: 36px; }
* { box-sizing: border-box; }
body { font-family: -apple-system, 'Helvetica Neue', Roboto, Arial, sans-serif; color: ${colors.ink}; font-size: 12px; margin: 0; }
.top { background: ${colors.evergreen}; color: #fff; border-radius: 16px; padding: 20px 22px; }
.brand { display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 13px; }
.mark { width: 22px; height: 22px; border-radius: 6px; background: ${colors.evergreenDark}; color: ${colors.linen}; text-align: center; line-height: 22px; font-weight: 800; }
.top h1 { font-size: 26px; margin: 10px 0 2px; letter-spacing: -0.5px; }
.top .who { color: ${colors.onGreenMuted}; }
.headline { margin-top: 12px; font-size: 13px; }
.stats { display: flex; gap: 10px; margin: 16px 0 4px; }
.stat { flex: 1; border: 1px solid ${colors.border}; border-radius: 12px; padding: 10px 12px; }
.stat .label { color: ${colors.inkMuted}; font-size: 11px; }
.stat .value { font-size: 18px; font-weight: 700; margin-top: 2px; font-variant-numeric: tabular-nums; }
h2 { font-size: 14px; margin: 20px 0 6px; }
table { width: 100%; border-collapse: collapse; border: 1px solid ${colors.border}; border-radius: 12px; }
tr { page-break-inside: avoid; }
td { padding: 8px 12px; border-top: 1px solid ${colors.divider}; vertical-align: middle; }
tr:first-child td { border-top: none; }
.num { width: 1%; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; font-weight: 600; }
.muted { color: ${colors.inkMuted}; font-weight: 400; }
.over { color: ${colors.overInk}; }
.name { font-weight: 600; }
.small { color: ${colors.inkMuted}; font-size: 11px; margin-top: 2px; }
.date { color: ${colors.inkMuted}; white-space: nowrap; width: 52px; }
.track { height: 6px; border-radius: 3px; background: ${colors.track}; margin-top: 6px; overflow: hidden; }
.fill { height: 6px; border-radius: 3px; }
.total td { font-weight: 700; background: ${colors.linen}; }
.foot { margin-top: 24px; color: ${colors.inkMuted}; font-size: 10px; text-align: center; }
</style></head><body>
<div class="top">
<div class="brand"><span class="mark">M</span>MonthFin</div>
<h1>${monthName}</h1>
<div class="who">${escapeHtml(report.householdName)} · ${t('report.monthly')}</div>
<div class="headline">${escapeHtml(reportHeadline(report))}</div>
</div>
<div class="stats">
<div class="stat"><div class="label">${t('report.moneyIn')}</div><div class="value">${money(report.incomeCents)}</div></div>
<div class="stat"><div class="label">${t('report.spent')}</div><div class="value">${money(report.spentCents + report.debtPaidCents)}</div><div class="small">${
    report.debtPaidCents > 0
      ? t('report.inclDebt', { amount: money(report.debtPaidCents) })
      : '&nbsp;'
  }</div></div>
<div class="stat"><div class="label">${t('report.savedLabel')}</div><div class="value">${money(report.savedCents)}</div></div>
<div class="stat"><div class="label">${t('report.moneyLeft')}</div><div class="value" style="color:${leftColor}">${money(report.leftCents)}</div>${previous}</div>
</div>
${sections.join('\n')}
<div class="foot">${escapeHtml(t('report.foot', { date: formatDate(parseDateKey(report.madeOn), t('report.footDate')) }))}</div>
</body></html>`;
}
