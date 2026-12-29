import type { OwnSubscription } from '@/lib/plans';
import type { Streak } from '@/lib/streak';
import type {
  DocumentData,
  FirestoreDataConverter,
  QueryDocumentSnapshot,
} from '@react-native-firebase/firestore';

import type {
  Account,
  Budget,
  Category,
  CoachChart,
  CoachLink,
  CoachMessage,
  CoachState,
  CoachThread,
  DebtPlan,
  Entry,
  Goal,
  Household,
  MonthSummary,
  PurchaseKind,
  PurchasePay,
  PurchasePlan,
  RecurringItem,
  ReminderSettings,
  UserProfile,
} from '@/types';
import { ENTRY_TYPES } from '@/types';

// Converters turn raw Firestore data into typed objects (and back), so screens never
// deal with `any`. Timestamps become Dates; missing optional fields get safe defaults.

interface TimestampLike {
  toDate(): Date;
}

function toDate(value: unknown): Date | null {
  if (value && typeof value === 'object' && 'toDate' in value) {
    return (value as TimestampLike).toDate();
  }
  return null;
}

const asString = (value: unknown, fallback = ''): string =>
  typeof value === 'string' ? value : fallback;
const asNumber = (value: unknown, fallback = 0): number =>
  typeof value === 'number' ? value : fallback;
const asBool = (value: unknown, fallback = false): boolean =>
  typeof value === 'boolean' ? value : fallback;
const asCentsMap = (value: unknown): Record<string, number> => {
  if (!value || typeof value !== 'object') return {};
  const out: Record<string, number> = {};
  for (const [key, cents] of Object.entries(value as Record<string, unknown>)) {
    if (typeof cents === 'number') out[key] = cents;
  }
  return out;
};

/** Write side: drop the `id` (it is the document id, not a field) and undefined values. */
function withoutId<T extends { id?: string }>(model: T): DocumentData {
  const { id: _id, ...rest } = model;
  return Object.fromEntries(Object.entries(rest).filter(([, value]) => value !== undefined));
}

function makeConverter<T extends object>(
  read: (data: DocumentData, id: string) => T,
): FirestoreDataConverter<T> {
  return {
    toFirestore: (model) => withoutId(model as { id?: string }),
    fromFirestore: (snapshot: QueryDocumentSnapshot) => read(snapshot.data(), snapshot.id),
  };
}

export const userConverter = makeConverter<UserProfile>((d) => ({
  name: asString(d.name),
  lastName: asString(d.lastName),
  email: asString(d.email),
  householdId: typeof d.householdId === 'string' ? d.householdId : null,
  onboardedAt: toDate(d.onboardedAt),
  createdAt: toDate(d.createdAt),
  coachConsentAt: toDate(d.coachConsentAt),
  coachWelcomedAt: toDate(d.coachWelcomedAt),
  language: d.language === 'en' || d.language === 'fr' ? d.language : null,
  phoneLanguage: d.phoneLanguage === 'en' || d.phoneLanguage === 'fr' ? d.phoneLanguage : undefined,
  device:
    d.device && typeof d.device === 'object' && typeof d.device.app === 'string'
      ? {
          app: d.device.app,
          platform: d.device.platform === 'android' ? 'android' : 'ios',
          os: asString(d.device.os),
          model: asString(d.device.model),
        }
      : undefined,
  removedFrom:
    d.removedFrom && typeof d.removedFrom === 'object'
      ? {
          householdName: asString(d.removedFrom.householdName),
          ownerName: asString(d.removedFrom.ownerName),
          at: toDate(d.removedFrom.at),
          reason: d.removedFrom.reason === 'plan-ended' ? 'plan-ended' : 'removed',
        }
      : null,
}));

export const householdConverter = makeConverter<Household>((d, id) => ({
  id,
  name: asString(d.name),
  ownerId: asString(d.ownerId),
  memberIds: Array.isArray(d.memberIds)
    ? d.memberIds.filter((m: unknown): m is string => typeof m === 'string')
    : [],
  members: (d.members ?? {}) as Household['members'],
  audience: d.audience === 'solo' ? 'solo' : 'couple',
  partnerName: asString(d.partnerName),
  children: Array.isArray(d.children)
    ? d.children.filter((c: unknown): c is string => typeof c === 'string')
    : [],
  currency: 'USD',
  createdAt: toDate(d.createdAt),
  couple: asCouple(d.couple),
}));

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

function asCouple(value: unknown): Household['couple'] {
  if (!value || typeof value !== 'object') return null;
  const data = value as Record<string, unknown>;
  if (typeof data.ownerId !== 'string' || typeof data.expiresOn !== 'string') return null;
  return DAY_KEY.test(data.expiresOn) ? { ownerId: data.ownerId, expiresOn: data.expiresOn } : null;
}

/** subscriptions/{uid}: their own MonthFin Pro plan, kept by the server from the store. */
export function asOwnSubscription(d: DocumentData | undefined): OwnSubscription | null {
  if (!d) return null;
  const plan = d.plan === 'basic' || d.plan === 'single' || d.plan === 'couple' ? d.plan : null;
  const expiresOn = asString(d.expiresOn);
  if (!plan || !DAY_KEY.test(expiresOn)) return null;
  return {
    plan,
    billing: d.billing === 'monthly' ? 'monthly' : 'yearly',
    expiresOn,
    willRenew: d.willRenew === true,
    ...(d.given === true ? { given: true } : {}),
    ...(d.trial === true ? { trial: true } : {}),
  };
}

export const categoryConverter = makeConverter<Category>((d, id) => ({
  id,
  name: asString(d.name),
  kind: d.kind === 'income' ? 'income' : 'expense',
  icon: asString(d.icon, 'circle'),
  order: asNumber(d.order),
  quick: asBool(d.quick),
  archived: asBool(d.archived),
}));

export const budgetConverter = makeConverter<Budget>((d, id) => ({
  id,
  plannedCents: asCentsMap(d.plannedCents),
}));

export const accountConverter = makeConverter<Account>((d, id) => ({
  id,
  name: asString(d.name),
  type: d.type === 'credit_card' || d.type === 'savings' ? d.type : 'debt',
  openingBalanceCents: asNumber(d.openingBalanceCents),
  openedOn: asString(d.openedOn),
  interestRate: typeof d.interestRate === 'number' ? d.interestRate : undefined,
  minPaymentCents: typeof d.minPaymentCents === 'number' ? d.minPaymentCents : undefined,
}));

export const recurringConverter = makeConverter<RecurringItem>((d, id) => ({
  id,
  name: asString(d.name),
  template: d.template as RecurringItem['template'],
  frequency: d.frequency as RecurringItem['frequency'],
  dueDay: typeof d.dueDay === 'number' ? d.dueDay : undefined,
  nextDate: asString(d.nextDate),
  remind: asBool(d.remind),
  estimate: asBool(d.estimate),
}));

export const goalConverter = makeConverter<Goal>((d, id) => ({
  id,
  name: asString(d.name),
  type: d.type === 'pay_off' ? 'pay_off' : 'save',
  targetCents: asNumber(d.targetCents),
  targetDate: asString(d.targetDate),
  startMonth: typeof d.startMonth === 'string' ? d.startMonth : undefined,
  accountId: typeof d.accountId === 'string' ? d.accountId : undefined,
  monthlyCents: typeof d.monthlyCents === 'number' ? d.monthlyCents : undefined,
  purchase: asPurchase(d.purchase),
}));

const PURCHASE_KINDS: PurchaseKind[] = ['car', 'home', 'home_repair', 'trip', 'furniture', 'other'];
const PURCHASE_PAYS: PurchasePay[] = ['cash', 'loan', 'mix'];

/** The Big purchase plan stored on a goal, or undefined for other goals. */
function asPurchase(value: unknown): PurchasePlan | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const p = value as Record<string, unknown>;
  return {
    kind: PURCHASE_KINDS.find((k) => k === p.kind) ?? 'other',
    priceCents: asNumber(p.priceCents),
    pay: PURCHASE_PAYS.find((k) => k === p.pay) ?? 'cash',
    downPaymentCents: asNumber(p.downPaymentCents),
    rateBps: asNumber(p.rateBps),
    termMonths: asNumber(p.termMonths),
    runningCents: asNumber(p.runningCents),
    ...(typeof p.freedCents === 'number' ? { freedCents: asNumber(p.freedCents) } : {}),
  };
}

export const entryConverter = makeConverter<Entry>((d, id) => ({
  id,
  type: ENTRY_TYPES.find((type) => type === d.type) ?? 'expense',
  amountCents: asNumber(d.amountCents),
  date: asString(d.date),
  month: asString(d.month),
  categoryId: typeof d.categoryId === 'string' ? d.categoryId : undefined,
  accountId: typeof d.accountId === 'string' ? d.accountId : undefined,
  memberId: asString(d.memberId),
  note: typeof d.note === 'string' ? d.note : undefined,
  recurringId: typeof d.recurringId === 'string' ? d.recurringId : undefined,
  createdAt: toDate(d.createdAt),
  updatedAt: toDate(d.updatedAt),
}));

export const monthConverter = makeConverter<MonthSummary>((d) => ({
  incomeCents: asNumber(d.incomeCents),
  spentCents: asNumber(d.spentCents),
  savedCents: asNumber(d.savedCents),
  debtPaidCents: asNumber(d.debtPaidCents),
  newDebtCents: asNumber(d.newDebtCents),
  carriedCents: asNumber(d.carriedCents),
  byCategory: asCentsMap(d.byCategory),
  entryCount: asNumber(d.entryCount),
}));

export const streakConverter = makeConverter<Streak>((d) => ({
  current: asNumber(d.current),
  best: asNumber(d.best),
  lastLoggedOn: typeof d.lastLoggedOn === 'string' ? d.lastLoggedOn : null,
  freeDayOn: typeof d.freeDayOn === 'string' ? d.freeDayOn : null,
}));

/** users/{uid}/private/wins: when each badge was first seen, so it is celebrated once. */
export interface WinsRecord {
  earned: Record<string, string>;
}

export const winsConverter = makeConverter<WinsRecord>((d) => {
  const earned: Record<string, string> = {};
  for (const [id, day] of Object.entries((d.earned ?? {}) as Record<string, unknown>)) {
    if (typeof day === 'string') earned[id] = day;
  }
  return { earned };
});

export const debtPlanConverter = makeConverter<DebtPlan>((d) => ({
  strategy: d.strategy === 'avalanche' ? 'avalanche' : 'snowball',
  extraCents: asNumber(d.extraCents),
  startedOn: asString(d.startedOn),
}));

export const remindersConverter = makeConverter<ReminderSettings>((d) => ({
  daily: asBool(d.daily, true),
  dailyHour: asNumber(d.dailyHour, 20),
  dailyMinute: asNumber(d.dailyMinute, 0),
  bills: asBool(d.bills, true),
  billDaysBefore: asNumber(d.billDaysBefore, 2),
  checkin: asBool(d.checkin, true),
  paydays: asBool(d.paydays, true),
  paydayEmail: asBool(d.paydayEmail, true),
  checkinEmail: asBool(d.checkinEmail, true),
  winsEmail: asBool(d.winsEmail, true),
  budgetAlerts: asBool(d.budgetAlerts, true),
  partner: asBool(d.partner, false),
  partnerMinCents: asNumber(d.partnerMinCents, 10000),
  quiet: asBool(d.quiet, true),
  quietStartHour: asNumber(d.quietStartHour, 22),
  quietEndHour: asNumber(d.quietEndHour, 7),
  timeZone: asString(d.timeZone),
}));

export const coachStateConverter = makeConverter<CoachState>((d) => ({
  plan: d.plan === 'pro' ? 'pro' : 'free',
  freeUsed: asNumber(d.freeUsed),
  freeMonth: asString(d.freeMonth),
  dayKey: asString(d.dayKey),
  dayCount: asNumber(d.dayCount),
}));

export const coachThreadConverter = makeConverter<CoachThread>((d, id) => ({
  id,
  title: asString(d.title, 'Chat'),
  month: asString(d.month),
  createdAt: toDate(d.createdAt),
  updatedAt: toDate(d.updatedAt),
  messageCount: asNumber(d.messageCount),
}));

/** A saved chart, or undefined when it is missing or not in the expected shape. */
function asCoachChart(value: unknown): CoachChart | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const { kind, title, bars } = value as { kind?: unknown; title?: unknown; bars?: unknown };
  if (!Array.isArray(bars) || bars.length === 0) return undefined;
  const out: CoachChart['bars'] = [];
  for (const bar of bars as Record<string, unknown>[]) {
    if (!bar || typeof bar.label !== 'string' || typeof bar.amountCents !== 'number') {
      return undefined;
    }
    out.push({
      label: bar.label,
      amountCents: bar.amountCents,
      planCents: typeof bar.planCents === 'number' ? bar.planCents : null,
    });
  }
  return { kind: kind === 'pie' ? 'pie' : 'bar', title: asString(title), bars: out };
}

/** A saved link, or undefined when it is missing or not in the expected shape. */
function asCoachLink(value: unknown): CoachLink | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const { id, kind, title, url } = value as Record<string, unknown>;
  if (typeof id !== 'string' || typeof url !== 'string') return undefined;
  if (kind !== 'guide' && kind !== 'help' && kind !== 'privacy' && kind !== 'terms') {
    return undefined;
  }
  return { id, kind, title: asString(title), url };
}

export const coachMessageConverter = makeConverter<CoachMessage>((d, id) => ({
  id,
  role: d.role === 'coach' ? 'coach' : 'user',
  text: asString(d.text),
  chart: asCoachChart(d.chart),
  link: asCoachLink(d.link),
  createdAt: toDate(d.createdAt),
}));
