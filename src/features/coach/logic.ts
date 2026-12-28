// Coach screens: pure rules (no React, no Firebase), tested in __tests__/logic.test.ts.

import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns';

import {
  COACH_CHAT_DAYS,
  COACH_DAILY_LIMIT,
  COACH_FEW_LEFT,
  COACH_QUESTION_MAX_CHARS,
  coachFreeRule,
  coachProLimit,
  planKey,
  type CoachLimits,
  type FreeRule,
} from '@/lib/coach';
import {
  addMonthsToKey,
  formatDate,
  formatMoney,
  monthInText,
  monthOfDateKey,
  parseDateKey,
  toDateKey,
} from '@/lib/money';
import type { Category, CoachChart, CoachLink, CoachState, DateKey, MonthKey } from '@/types';
import { currentLanguage, t } from '@/lib/i18n';

/** MonthFin's website: the only place a Coach link can open. */
const SITE = 'https://www.monthfin.com';

/**
 * Where a link under an answer opens, and whether to say the page is in English. Privacy and
 * Terms open in the app's language (they have French versions); guides and Help are English
 * only for now, so in French the card says the browser can translate them. Anything that
 * isn't a monthfin.com page is never opened.
 */
export function linkTarget(
  link: CoachLink,
  lang: 'en' | 'fr',
): { url: string; englishOnly: boolean } | null {
  if (link.kind === 'privacy') {
    return {
      url: lang === 'fr' ? `${SITE}/fr/confidentialite` : `${SITE}/privacy`,
      englishOnly: false,
    };
  }
  if (link.kind === 'terms') {
    return { url: lang === 'fr' ? `${SITE}/fr/conditions` : `${SITE}/terms`, englishOnly: false };
  }
  if (!link.url.startsWith(`${SITE}/`)) return null;
  return { url: link.url, englishOnly: lang === 'fr' };
}

/** Why a question can't be sent now. */
export type CoachLimit = 'paywall' | 'month-cap' | 'daily-cap';

/**
 * Questions left in the plan's period (`freeLeft`: MonthFin Essential's month or day, or MonthFin
 * Pro's month) and today.
 */
export function questionsLeft(
  state: CoachState | null,
  today: DateKey,
  dailyLimit: number = COACH_DAILY_LIMIT,
  free: FreeRule = coachFreeRule(),
  proLimit: number = coachProLimit(),
): { freeLeft: number; todayLeft: number } {
  const usedToday = state && state.dayKey === today ? state.dayCount : 0;
  // Each plan counts in its own period (set on the admin dashboard); a new one starts again at
  // the full number.
  const plan = state?.plan ?? 'free';
  const used = state && state.freeMonth === planKey(plan, free.period, today) ? state.freeUsed : 0;
  return {
    freeLeft: Math.max(0, (plan === 'pro' ? proLimit : free.limit) - used),
    todayLeft: Math.max(0, dailyLimit - usedToday),
  };
}

/**
 * The Coach counters with the plan the person has now. The server decides Pro from their live
 * subscription at each question; the stored `plan` only changes then, so right after buying
 * (or once a plan ends) it would still say the old one.
 */
export function withPlan(state: CoachState | null, pro: boolean): CoachState | null {
  const plan = pro ? 'pro' : 'free';
  if (state) return state.plan === plan ? state : { ...state, plan };
  return pro ? { plan, freeUsed: 0, freeMonth: '', dayKey: '', dayCount: 0 } : null;
}

/**
 * When the free questions come back: "Friday, January 1", the 1st of next month, or tomorrow
 * when they come back each day.
 */
export function freeBackDate(today: DateKey, free: FreeRule = coachFreeRule()): string {
  const back =
    free.period === 'day'
      ? addDays(parseISO(today), 1)
      : parseISO(`${addMonthsToKey(monthOfDateKey(today), 1)}-01`);
  return formatDate(back, t('dates.dayLong'));
}

/** "Your 3 free questions come back on Friday, January 1." */
export function freeBackText(today: DateKey, free: FreeRule = coachFreeRule()): string {
  return t('coach.freeBack', { count: free.limit, date: freeBackDate(today, free) });
}

/** The numbers the plan features' texts use: MonthFin Essential's rule and Pro's month. */
export function featureParams(): { rule: string; pro: number } {
  return { rule: freeRuleText(), pro: coachProLimit() };
}

/** "3 free questions a month" or "10 free questions a day", as set on the dashboard. */
export function freeRuleText(free: FreeRule = coachFreeRule()): string {
  return t(free.period === 'day' ? 'coach.freeRuleDay' : 'coach.freeRuleMonth', {
    count: free.limit,
  });
}

/** Whether the next question is stopped, by the limits that are on (the function checks too). */
export function coachLimit(
  state: CoachState | null,
  today: DateKey,
  limits: CoachLimits,
  dailyLimit: number = COACH_DAILY_LIMIT,
): CoachLimit | null {
  const { freeLeft, todayLeft } = questionsLeft(state, today, dailyLimit);
  if (limits.paywall && freeLeft === 0) return state?.plan === 'pro' ? 'month-cap' : 'paywall';
  if (limits.dailyCap && todayLeft === 0) return 'daily-cap';
  return null;
}

/**
 * The pill under the title. With the paywall on: free questions left, or Coach Pro's left
 * today. With only the daily cap on: nothing until few are left today. Null hides it.
 */
export function pillText(
  state: CoachState | null,
  today: DateKey,
  limits: CoachLimits,
  dailyLimit: number = COACH_DAILY_LIMIT,
): string | null {
  const { freeLeft, todayLeft } = questionsLeft(state, today, dailyLimit);
  if (!limits.paywall) {
    if (!limits.dailyCap || todayLeft > COACH_FEW_LEFT) return null;
    if (todayLeft === 0) return t('coach.backMidnight');
    return t('coach.leftToday', { count: todayLeft });
  }
  if (state?.plan === 'pro') {
    if (freeLeft === 0) return t('coach.proMonthDone');
    return todayLeft === 0 ? t('coach.proMidnight') : t('coach.proLeft', { count: freeLeft });
  }
  const daily = coachFreeRule().period === 'day';
  if (freeLeft === 0) return t(daily ? 'coach.noFreeToday' : 'coach.noFree');
  return t(daily ? 'coach.freeLeftToday' : 'coach.freeLeft', { count: freeLeft });
}

/** A question can be sent when it has words and fits the 500 characters. */
export function canSend(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.length > 0 && trimmed.length <= COACH_QUESTION_MAX_CHARS;
}

/** What went wrong with a question, from askCoach's error. */
export type CoachProblem =
  'offline' | 'paywall' | 'month-cap' | 'daily-cap' | 'deleted' | 'paused' | 'failed';

export function coachProblem(error: { status?: string; reason?: string } | null): CoachProblem {
  if (!error) return 'failed';
  if (error.status === 'OFFLINE') return 'offline';
  if (error.status === 'RESOURCE_EXHAUSTED') {
    if (error.reason === 'daily-cap' || error.reason === 'month-cap') return error.reason;
    return 'paywall';
  }
  if (error.status === 'NOT_FOUND') return 'deleted';
  // Coach was put to rest on the admin dashboard.
  if (error.status === 'UNAVAILABLE' && error.reason === 'paused') return 'paused';
  return 'failed';
}

const PROBLEM_KEYS = {
  offline: 'coach.offline',
  failed: 'coach.failed',
  deleted: 'coach.deleted',
  paused: 'coach.paused',
  paywall: 'coach.paywall',
  'month-cap': 'coach.monthCap',
  'daily-cap': 'coach.dailyCap',
} as const;

/** The words shown in the chat for a problem (the paywall and the cap have their own cards). */
export function problemText(problem: CoachProblem): string {
  if (problem === 'paywall' && coachFreeRule().period === 'day') return t('coach.paywallToday');
  return t(PROBLEM_KEYS[problem]);
}

/** "Answers from your December numbers" under the title. */
export function coachSubtitle(today: DateKey): string {
  return t('coach.subtitle', { month: monthInText(monthOfDateKey(today), 'MMMM') });
}

/** Under an answer: "Based on your December totals". */
export function answerNote(month: MonthKey): string {
  return t('coach.answerNote', { month: monthInText(month, 'MMMM') });
}

/** A chat in Past chats: "Today · 2 messages", "Dec 9 · 6 messages", "Nov 14, 2025 · 4 messages". */
export function threadSubtitle(
  updatedAt: Date | null,
  messageCount: number,
  today: DateKey,
): string {
  const count = t('coach.messages', { count: messageCount });
  if (!updatedAt) return count;
  const day = format(updatedAt, 'yyyy-MM-dd');
  let when: string;
  if (day === today) when = t('dates.today');
  else if (day.slice(0, 4) === today.slice(0, 4)) when = formatDate(updatedAt, t('dates.monthDay'));
  else when = formatDate(updatedAt, t('dates.monthDayYear'));
  return `${when} · ${count}`;
}

/**
 * Days until an unused chat is deleted (COACH_CHAT_DAYS after its last question): 30 on the day
 * of a question, 1 on its last day; 0 or less once it's due (it goes that night, so Past chats
 * hides it). Asking in the chat starts the count again.
 */
export function chatDaysLeft(lastUsed: Date | null, today: DateKey): number {
  if (!lastUsed) return COACH_CHAT_DAYS;
  return COACH_CHAT_DAYS - differenceInCalendarDays(parseISO(today), lastUsed);
}

/** "Deletes in 12 days", or "Deletes tomorrow" on its last day, for a Past chats row. */
export function deletesIn(daysLeft: number): string {
  return daysLeft <= 1 ? t('coach.deletesTomorrow') : t('coach.deletesIn', { count: daysLeft });
}

/** The spending category furthest over its plan this month; null when none is over. */
export function mostOverCategory(
  categories: Pick<Category, 'id' | 'name' | 'kind'>[],
  actual: Record<string, number>,
  planned: Record<string, number>,
): string | null {
  let best: { name: string; over: number } | null = null;
  for (const category of categories) {
    if (category.kind !== 'expense') continue;
    const plan = planned[category.id] ?? 0;
    const over = (actual[category.id] ?? 0) - plan;
    if (plan > 0 && over > 0 && (!best || over > best.over)) best = { name: category.name, over };
  }
  return best?.name ?? null;
}

/** How many days after agreeing the long first hello can still show (see isFirstWelcome). */
export const FIRST_WELCOME_DAYS = 7;

/**
 * Whether Coach greets with the long first welcome: not shown yet, and the person just agreed
 * in Meet Coach (or within the last week). People who agreed before this came in start on the
 * short welcome back.
 */
export function isFirstWelcome(
  {
    welcomedAt,
    consentAt,
    agreedNow,
  }: { welcomedAt: Date | null; consentAt: Date | null; agreedNow: boolean },
  today: DateKey,
): boolean {
  if (welcomedAt) return false;
  if (agreedNow) return true;
  if (!consentAt) return false;
  return toDateKey(consentAt) >= toDateKey(addDays(parseDateKey(today), -FIRST_WELCOME_DAYS));
}

/**
 * Coach's hello on an empty chat. The first time after agreeing in Meet Coach: the long
 * welcome. After that (Josue's rule): short welcome backs, one picked at random each time.
 */
export function welcomeTexts(first: boolean, hello: string, name: string): string[] {
  if (first) {
    return [
      name
        ? t('coach.welcomeName', { greeting: hello, name })
        : t('coach.welcome', { greeting: hello }),
    ];
  }
  const hi = name ? t('coach.hiName', { greeting: hello, name }) : hello;
  return [
    t('coach.back1', { hi }),
    t('coach.back2', { hi }),
    t('coach.back3', { hi }),
    t('coach.back4', { hi }),
  ];
}

/**
 * Coach's suggested questions (the welcome's "Try asking", Home's Ask Coach card): a pool fitted
 * to what the household has, from which a few are picked at random each time (`pickQuestions`),
 * so they aren't the same every time (Josue's rule).
 */
export function suggestions(
  overCategory: string | null,
  hasDebts: boolean,
  hasGoals = false,
): string[] {
  return [
    t('coach.qHow'),
    overCategory ? t('coach.qOver', { category: overCategory }) : t('coach.qWhere'),
    hasDebts ? t('coach.qDebtFree') : t('coach.qSave'),
    t('coach.qAfford'),
    t('coach.qLeft'),
    t('coach.qCutBack'),
    t('coach.qLastMonth'),
    t('coach.qEmergency'),
    t('coach.qBills'),
    t('coach.qWeekend'),
    t('coach.qYear'),
    t('coach.qNoSpend'),
    t('coach.qHabit'),
    ...(overCategory ? [t('coach.qWhere')] : []),
    ...(hasDebts ? [t('coach.qDebtExtra')] : []),
    ...(hasGoals ? [t('coach.qGoals')] : []),
  ];
}

/**
 * "Ask Coach about December" chips on Activity: a pool of questions about the month shown (two
 * are picked at random each time). Any month up to this one with entries: Coach sees every
 * month the person's plan opens in Activity.
 */
export function activityQuestions({
  month,
  currentMonth,
  overCategory,
  hasEntries,
  previousHasEntries,
}: {
  month: MonthKey;
  currentMonth: MonthKey;
  overCategory: string | null;
  hasEntries: boolean;
  previousHasEntries: boolean;
}): string[] {
  if (!hasEntries || month > currentMonth) return [];
  const name = monthInText(month, 'MMMM');
  const previous = addMonthsToKey(month, -1);
  const previousName = monthInText(previous, 'MMMM');
  const current = month === currentMonth;
  const questions = current
    ? [
        overCategory
          ? t('coachQuestions.overNow', { category: overCategory })
          : t('coachQuestions.howNow'),
        t('coachQuestions.leftNow', { month: name }),
        t('coachQuestions.whereNow', { month: name }),
        t('coachQuestions.betterNext'),
      ]
    : [
        overCategory
          ? t('coachQuestions.overPast', { category: overCategory, month: name })
          : t('coachQuestions.howPast', { month: name }),
        t('coachQuestions.wherePast', { month: name }),
        t('coachQuestions.wentWell', { month: name }),
        t('coachQuestions.learnPast', { month: name }),
      ];
  if (previousHasEntries) {
    questions.push(
      current
        ? t('coachQuestions.compareNow', { previous: previousName })
        : t('coachQuestions.comparePast', { month: name, previous: previousName }),
    );
  }
  return questions;
}

/** One column of a Coach bar chart (Activity's "Income vs spending" look), ready to draw. */
export interface ChartColumn {
  label: string;
  /** Short amount over the bar: $382, $1.2k, $12k. */
  shortText: string;
  /** Bar heights, 0 to 1 of the biggest number in the chart; plan is null without a plan. */
  height: number;
  planHeight: number | null;
  /** Spent bars are harvest (red over plan); bars of a chart without plans are green. */
  tone: 'evergreen' | 'harvest' | 'over';
  /** The amount in full, with the plan: "$382 of $200 plan, $182 over" (the large-text list). */
  detail: string;
  /** What a screen reader says for the column. */
  spoken: string;
}

const whole = (cents: number) => formatMoney(cents, { whole: true });

/** $382, $1.2k, $12k (whole dollars), for labels over narrow bars. */
export function shortMoney(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const dollars = Math.round(Math.abs(cents) / 100);
  const fr = currentLanguage() === 'fr';
  // French puts the sign after the number: "382 $", "1,2 k$".
  const put = (n: string, k: string) => (fr ? `${sign}${n}\u00a0${k}$` : `${sign}$${n}${k}`);
  if (dollars < 1000) return put(String(dollars), '');
  if (dollars < 10000) {
    const short = (dollars / 1000).toFixed(1).replace(/\.0$/, '');
    return put(fr ? short.replace('.', ',') : short, 'k');
  }
  return put(String(Math.round(dollars / 1000)), 'k');
}

/**
 * Coach's bar chart as columns. With plans it reads like Activity's chart: the plan in green
 * next to what was spent in harvest, which turns red when it goes over the plan (the budget
 * colors). A chart without plans is one green bar per label; a below-zero amount is red.
 */
export function chartColumns(chart: CoachChart): ChartColumn[] {
  const biggest = Math.max(
    1,
    ...chart.bars.map((b) => Math.max(Math.abs(b.amountCents), b.planCents ?? 0)),
  );
  const withPlans = chart.bars.some((b) => b.planCents !== null);
  return chart.bars.map((bar) => {
    const plan = bar.planCents;
    const over = plan !== null && bar.amountCents > plan;
    let tone: ChartColumn['tone'] = withPlans ? 'harvest' : 'evergreen';
    if (bar.amountCents < 0 || over) tone = 'over';
    const planText = plan === null ? '' : t('coach.ofPlan', { amount: whole(plan) });
    const overText =
      over && plan !== null ? t('coach.overBy', { amount: whole(bar.amountCents - plan) }) : '';
    const detail = `${whole(bar.amountCents)}${planText}${overText}`;
    return {
      label: bar.label,
      shortText: shortMoney(bar.amountCents),
      height: Math.abs(bar.amountCents) / biggest,
      planHeight: plan === null ? null : plan / biggest,
      tone,
      detail,
      spoken: `${bar.label}: ${detail}`,
    };
  });
}

/** One slice of a Coach pie, ready to draw. */
export interface PieSlice {
  label: string;
  amountText: string;
  /** Whole percent of the total, e.g. "41%". */
  percentText: string;
  /** Where the slice starts and ends, as a share of the circle (0 to 1). */
  start: number;
  end: number;
  spoken: string;
}

/** Coach's pie as slices, biggest first (whatever order Claude gave them in). */
export function pieSlices(chart: CoachChart): PieSlice[] {
  const bars = chart.bars
    .filter((b) => b.amountCents > 0)
    .sort((a, b) => b.amountCents - a.amountCents);
  const total = bars.reduce((sum, b) => sum + b.amountCents, 0);
  let at = 0;
  return bars.map((bar) => {
    const share = bar.amountCents / total;
    const slice = {
      label: bar.label,
      amountText: whole(bar.amountCents),
      percentText: `${Math.round(share * 100)}%`,
      start: at,
      end: at + share,
      spoken: `${bar.label}: ${whole(bar.amountCents)}, ${Math.round(share * 100)}%`,
    };
    at += share;
    return slice;
  });
}

/** An SVG path for a donut slice from `start` to `end` (shares of the circle, from 12 o'clock). */
export function donutPath(start: number, end: number, size: number, thickness: number): string {
  const r = size / 2;
  const inner = r - thickness;
  // A whole circle can't be one arc: draw it as two halves.
  if (end - start >= 0.9999) {
    return `${donutPath(0, 0.5, size, thickness)} ${donutPath(0.5, 1, size, thickness)}`;
  }
  const point = (share: number, radius: number) => {
    const angle = share * 2 * Math.PI - Math.PI / 2;
    return `${(r + radius * Math.cos(angle)).toFixed(2)} ${(r + radius * Math.sin(angle)).toFixed(2)}`;
  };
  const large = end - start > 0.5 ? 1 : 0;
  return [
    `M ${point(start, r)}`,
    `A ${r} ${r} 0 ${large} 1 ${point(end, r)}`,
    `L ${point(end, inner)}`,
    `A ${inner} ${inner} 0 ${large} 0 ${point(start, inner)}`,
    'Z',
  ].join(' ');
}

/** Typing effect for a new answer: about 40 ms a word, and never longer than 4 seconds. */
export const TYPE_MS_PER_WORD = 40;
export const TYPE_MAX_MS = 4000;

/** Milliseconds between words for an answer of this many words. */
export function typingStep(words: number): number {
  return Math.min(TYPE_MS_PER_WORD, TYPE_MAX_MS / Math.max(1, words));
}

/**
 * The part of an answer typed after `elapsedMs`, word by word. Spaces and line breaks are kept
 * as they are, so paragraphs and "- " lines appear as Coach wrote them.
 */
export function typedText(text: string, elapsedMs: number): { shown: string; done: boolean } {
  const parts = text.split(/(\s+)/); // words at even places, the spaces between at odd ones
  const words = Math.ceil(parts.length / 2);
  const count = Math.floor(Math.max(0, elapsedMs) / typingStep(words)) + 1;
  if (count >= words) return { shown: text, done: true };
  return { shown: parts.slice(0, count * 2 - 1).join(''), done: false };
}
