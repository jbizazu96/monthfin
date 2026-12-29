import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { CalendarDays, UserRound } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import {
  AmountPad,
  AppText,
  Button,
  CheckRow,
  Chip,
  DayPicker,
  NavHeader,
  Screen,
  TextField,
} from '@/components';
// Its own import: the animation library would load in every test that uses the components.
import { GlassSwitch } from '@/components/GlassSwitch';
import {
  createPayment,
  createEntry,
  updateEntry,
  recordPayday,
  createEntryForNewGoalSavings,
  reportWriteError,
  useAccounts,
  useBalanceEntries,
  useBudgets,
  useCategories,
  useEntriesInMonth,
  useGoals,
  useMonth,
  useRecurring,
  useReminderSettings,
  useStreak,
} from '@/lib/firebase';
import { askYesNo, showDialog, showNotice } from '@/lib/dialog';
import { successHaptic, warningHaptic } from '@/lib/haptics';
import { EMPTY_STREAK, logDay } from '@/lib/streak';
import { useToday } from '@/lib/hooks/useToday';
import { showToast } from '@/lib/toast';
import {
  addMonthsToKey,
  amountTextToCents,
  debtBalance,
  formatMoney,
  inStartingAmount,
  isDebtAccount,
  isValidDateKey,
  moneyAvailable,
  monthInText,
  monthOfDateKey,
} from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { goBack } from '@/lib/navigation';
import { colors, radius, screenPadding, sizes, space } from '@/theme';
import type { Cents, DateKey, EntryType } from '@/types';

import { budgetColors, planForMonth } from '@/features/activity/logic';
import { billForPayment, earlierOpenDue, frequencyLabel } from '@/features/bills/logic';
import { WhichPayment } from './WhichPayment';
import { billName, matchingBill } from '@/features/bills/suggest';
import { CategoryField } from '@/features/categories/CategoryField';
import { paymentCoversBill, repeatFrom, repeatingPayment, shortDate } from '@/features/debts/logic';
import { defaultPaidOn, matchPayday, paydayChoices } from '@/features/paydays/logic';

import { ImpactCard, type Impact } from './ImpactCard';
import { KindBackdrop } from './KindBackdrop';
import { LiveAmount } from './LiveAmount';
import { NoPaycheckHint, PaycheckPicker } from './PaycheckPicker';
import { PickTiles, type PickTile } from './PickTiles';
import { SavedBadge } from './SavedBadge';
import {
  budgetImpact,
  CARRY_ID,
  categoryTiles,
  dateChipLabel,
  debtImpact,
  entryTypeFor,
  needsNote,
  savingsImpact,
  TILE_COUNT,
  visibleChoices,
  type Choice,
  type Kind,
} from './logic';
import { useT, type TextKey } from '@/lib/i18n';

const KINDS: { value: Kind; label: TextKey }[] = [
  { value: 'expense', label: 'add.expense' },
  { value: 'income', label: 'add.income' },
  { value: 'debt', label: 'add.debt' },
  { value: 'savings', label: 'add.savings' },
];

/** Debt and Savings go both ways; the first option is the usual one. */
const DIRECTIONS: Partial<Record<Kind, { value: EntryType; label: TextKey }[]>> = {
  debt: [
    { value: 'debt_payment', label: 'add.payment' },
    { value: 'new_debt', label: 'add.borrowed' },
  ],
  savings: [
    { value: 'savings_deposit', label: 'add.putIn' },
    { value: 'savings_withdrawal', label: 'add.tookOut' },
  ],
};

/** Marks a savings goal that has no savings account yet, among the Savings choices. */
const GOAL_PREFIX = 'goal:';

/** How many days back the date chips go. */
const DAYS_BACK = 31;

/**
 * Mockup 12: Quick add. Pick the kind, type the amount, tap a category and Save.
 * Saving writes the entry and its month totals in one batch (src/lib/firebase/entries.ts),
 * without waiting for the server, so it works offline and closes at once.
 *
 * Layout: the amount stays at the top and the number pad at the bottom; the choices in
 * between scroll, so opening "More" or the date list never pushes the amount off screen.
 *
 * An amount typed but not saved is never lost by accident: switching tabs, Cancel, swiping
 * the screen down or the Android back button first asks "Save this entry?" (YES / NO).
 */
export function AddScreen() {
  const t = useT();
  // Debt detail's "Log a payment" opens this on Debt with that debt picked.
  const params = useLocalSearchParams<{ kind?: string; account?: string; date?: string }>();
  const startKind = KINDS.some((k) => k.value === params.kind) ? (params.kind as Kind) : 'expense';
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const uid = session?.user.uid ?? '';
  const categories = useCategories(hid) ?? [];
  const accounts = useAccounts(hid) ?? [];
  const goals = useGoals(hid) ?? [];
  const balanceEntries = useBalanceEntries(hid) ?? [];
  const recurring = useRecurring(hid) ?? [];
  const reminders = useReminderSettings(uid);
  const budgets = useBudgets(hid) ?? [];
  const streak = useStreak(uid);
  const today = useToday();
  const reduceMotion = useReducedMotion();

  const [kind, setKind] = useState<Kind>(startKind);
  const [direction, setDirection] = useState<EntryType | null>(null);
  const [amount, setAmount] = useState('');
  // The chosen category or account for each kind (none yet = the first choice).
  const [picked, setPicked] = useState<Partial<Record<Kind, string>>>(
    params.account ? { [startKind]: params.account } : {},
  );
  const [repeat, setRepeat] = useState(false);
  // An expense in a bill's category, near its due date, pays that bill (unless unchecked).
  const [paysBill, setPaysBill] = useState(true);
  const [showAll, setShowAll] = useState(false);
  // ?date= starts on that day ("Log for this day" on Activity's calendar); never a day ahead.
  const [date, setDate] = useState<DateKey | null>(
    params.date && isValidDateKey(params.date) && params.date <= today ? params.date : null,
  );
  const [pickingDate, setPickingDate] = useState(false);
  // A paycheck (Josue's rule): whose, and which of its paydays. The day it came is `date`.
  const [paycheckPick, setPaycheckPick] = useState<string | null>(null);
  const [payday, setPayday] = useState<DateKey | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<TextKey | null>(null);
  // Each Save with something missing shakes the amount once more.
  const [shake, setShake] = useState(0);
  // Where the note box is in the middle list, to scroll to it when it's missing.
  const [noteY, setNoteY] = useState(0);
  // And where the tiles and the paycheck part are, to bring a missing one into view on Save.
  const [tilesY, setTilesY] = useState(0);
  const [paycheckY, setPaycheckY] = useState(0);
  const [whichY, setWhichY] = useState(0);
  const middleRef = useRef<ScrollViewInstance>(null);
  // While the phone's keyboard is up (typing the note), the number pad steps aside, so the
  // note stays in view instead of being pushed off the screen.
  const keyboardUp = useKeyboardUp();
  // Just saved: "Saved" (and the streak) shows a moment, then Quick add closes.
  const [done, setDone] = useState<{ cents: Cents; streak: number } | null>(null);
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => goBack('/'), reduceMotion ? 500 : 950);
    return () => clearTimeout(timer);
  }, [done, reduceMotion]);

  const amountCents = amountTextToCents(amount);
  // A typed amount or note is something to keep: switching kinds or leaving asks first, so a
  // note never carries over to another kind by itself.
  const unsaved = amountCents > 0 || note.trim() !== '';

  const choices: Choice[] =
    kind === 'expense' || kind === 'income'
      ? categories
          .filter((category) => category.kind === kind)
          .map((category) => ({ id: category.id, label: category.name, quick: category.quick }))
      : [
          ...accounts
            .filter((account) =>
              kind === 'debt' ? isDebtAccount(account) : account.type === 'savings',
            )
            .map((account) => ({
              id: account.id,
              label: account.name,
              quick: true,
              subtitle:
                kind === 'debt'
                  ? t('add.left', {
                      amount: formatMoney(Math.max(0, debtBalance(account, balanceEntries)), {
                        whole: true,
                      }),
                    })
                  : undefined,
            })),
          // Savings goals made before goals had their own savings account: picking one
          // creates that account on save (see createEntryForNewGoalSavings).
          ...(kind === 'savings'
            ? goals
                .filter((goal) => goal.type === 'save' && !goal.accountId)
                .map((goal) => ({ id: `${GOAL_PREFIX}${goal.id}`, label: goal.name, quick: true }))
            : []),
        ];
  const usesCategory = kind === 'expense' || kind === 'income';
  // Nothing is picked for the person (Josue's rule): a category, debt or savings is tapped by
  // hand (a debt page's "Log a payment" opens with its debt picked).
  // Income's "Carried over" tile isn't a category (see CARRY_ID).
  const isCarry = kind === 'income' && picked.income === CARRY_ID;
  const selectedId =
    isCarry || (picked[kind] && choices.some((c) => c.id === picked[kind]))
      ? picked[kind]
      : undefined;
  const { shown, hasMore } = visibleChoices(choices, selectedId, showAll, TILE_COUNT);
  const directions = DIRECTIONS[kind];
  const type: EntryType = isCarry ? 'carry_over' : entryTypeFor(kind, direction);
  const day = date ?? today;
  const month = monthOfDateKey(day);
  const monthSummary = useMonth(hid, month);
  const myName = session?.household.members[uid]?.name ?? session?.profile.name ?? '';
  const kindLabel = t(KINDS.find((k) => k.value === kind)?.label ?? 'add.expense').toLowerCase();
  const isPayment = type === 'debt_payment';
  const debtAccount = isPayment ? accounts.find((a) => a.id === selectedId) : undefined;
  // A debt with a repeating payment: a payment logged here near its due date counts as that
  // one (so Home doesn't still show it as coming up). Without one, offer "Repeat every month".
  const existingRepeat = debtAccount ? repeatingPayment(recurring, debtAccount.id) : undefined;
  const covers =
    existingRepeat && paymentCoversBill(existingRepeat, day) ? existingRepeat : undefined;
  const bill =
    kind === 'expense' && selectedId
      ? billForPayment(recurring, 'expense', selectedId, day)
      : undefined;
  // The bill this payment pays (an expense ticked "This pays …", or a debt's repeating
  // payment). When an earlier due date in its month is still open (rent paid on Dec 28 while
  // Jan 1 is next and nothing paid Dec 1), Quick add asks which one it is (Josue's rule).
  const paysItem = covers ?? (bill && paysBill ? bill : undefined);
  const billEntries = useEntriesInMonth(paysItem ? hid : '', month);
  const earlier = paysItem && billEntries ? earlierOpenDue(paysItem, billEntries, day) : null;
  const [whichFor, setWhichFor] = useState<{ key: string; earlier: boolean } | null>(null);
  const whichKey = paysItem && earlier ? `${paysItem.id}|${earlier}` : '';
  const forEarlier = whichFor && whichFor.key === whichKey ? whichFor.earlier : null;
  // Rent, phone, a subscription: an expense can become a monthly bill here, unless it already
  // pays one or that category already has this bill (same name or about the same amount).
  // A paycheck is one of its paydays, in the month Quick add opened on (this month, or the day
  // Activity's "Log for this day" passed): never counted twice, and shown on Paychecks.
  const payMonth = monthOfDateKey(
    params.date && isValidDateKey(params.date) && params.date <= today ? params.date : today,
  );
  const paychecks =
    kind === 'income' && selectedId && !isCarry
      ? recurring.filter(
          (item) => item.template?.type === 'income' && item.template.categoryId === selectedId,
        )
      : [];
  const isPaycheck = paychecks.length > 0;
  // With one paycheck there is nothing to choose; with two (a couple), it's picked by hand.
  const paycheck =
    paychecks.length === 1 ? paychecks[0] : paychecks.find((item) => item.id === paycheckPick);
  const monthEntries = useEntriesInMonth(isPaycheck ? hid : '', payMonth) ?? [];
  const payChoices = paycheck ? paydayChoices(paycheck, monthEntries, payMonth, today) : [];
  const pickedPayday = payChoices.find((c) => c.date === payday && !c.received);
  // Every payday of the month is logged (or none has come yet): nothing to pick, so it says so
  // and offers Other income instead of "Pick which payday".
  const noOpenPayday = !!paycheck && !payChoices.some((c) => !c.received);
  const allPaydaysLogged = noOpenPayday && payChoices.length > 0;
  const otherIncomeCategory = categories.find((c) => c.kind === 'income' && needsNote('income', c));
  // The usual Paycheck category with no repeating paycheck behind it.
  const paycheckWithoutSchedule =
    kind === 'income' &&
    !isPaycheck &&
    categories.find((c) => c.id === selectedId)?.icon === 'briefcase';
  // Money carried over: one a month, on its 1st. Logging it again changes that one, and the
  // line under the amount says what last month ended with.
  const carryEntries = useEntriesInMonth(isCarry ? hid : '', month);
  const existingCarry = carryEntries?.find((e) => e.type === 'carry_over');
  const lastMonth = useMonth(hid, addMonthsToKey(month, -1));
  const noteNeeded = needsNote(
    type,
    categories.find((c) => c.id === selectedId),
  );
  const canRepeatExpense =
    kind === 'expense' &&
    !!selectedId &&
    !bill &&
    !matchingBill(recurring, { categoryId: selectedId, note, amountCents });

  /** What is missing before this can be saved, or null when it is ready. */
  function problem(): TextKey | null {
    if (amountCents <= 0) return AMOUNT_MISSING;
    if (usesCategory && !selectedId) return 'add.pickCategory';
    if (kind === 'debt' && !selectedId) {
      return choices.length > 0 ? 'add.pickDebt' : 'add.addDebtFirst';
    }
    if (kind === 'savings' && !selectedId && choices.length > 0) return 'add.pickSavings';
    if (isPaycheck && !paycheck) return 'add.pickPaycheck';
    if (noOpenPayday) return allPaydaysLogged ? 'add.allPaydaysLogged' : 'add.noPaydayYet';
    if (isPaycheck && !pickedPayday) return 'add.pickPayday';
    if (earlier && forEarlier === null) return 'bills.whichPick';
    // Expenses and "Other income" need a note (Josue's rules): see `needsNote`.
    if (noteNeeded && !note.trim()) return NOTE_MISSING;
    return null;
  }

  /** Save the entry. Returns false (and shows why) when something is missing. */
  function write(): boolean {
    const missing = problem();
    if (missing || !session) {
      setError(missing);
      return false;
    }
    const isCategory = usesCategory;
    const base = { type, amountCents, date: day, memberId: uid, note: note.trim() || undefined };
    // Not awaited: Firestore saves it on the phone at once and sends it when online.
    const goal = selectedId?.startsWith(GOAL_PREFIX)
      ? goals.find((g) => `${GOAL_PREFIX}${g.id}` === selectedId)
      : undefined;
    if (isCarry) {
      if (existingCarry) {
        updateEntry(hid, existingCarry, {
          type: 'carry_over',
          amountCents,
          date: existingCarry.date,
          note: note.trim() || existingCarry.note,
        }).catch(reportWriteError('updateEntry'));
      } else {
        createEntry(hid, { ...base, date: `${month}-01` }).catch(reportWriteError('createEntry'));
      }
    } else if (paycheck && pickedPayday) {
      // Linked to its payday; the next payday moves on only when this was it.
      recordPayday(
        hid,
        paycheck,
        { amountCents, date: day, memberId: uid, note: note.trim() || undefined },
        pickedPayday.isNext,
      ).catch(reportWriteError('recordPayday'));
    } else if (goal) {
      createEntryForNewGoalSavings(hid, goal, base).catch(reportWriteError('createEntry'));
    } else if (debtAccount) {
      createPayment(
        hid,
        { ...base, accountId: debtAccount.id },
        {
          covers,
          coversEarlier: !!earlier && forEarlier === true,
          repeat:
            repeat && !existingRepeat
              ? { name: debtAccount.name, remind: true, ...repeatFrom(day) }
              : undefined,
        },
      ).catch(reportWriteError('createPayment'));
    } else if (bill && paysBill) {
      createPayment(
        hid,
        { ...base, categoryId: selectedId },
        { covers: bill, coversEarlier: !!earlier && forEarlier === true },
      ).catch(reportWriteError('createPayment'));
    } else if (canRepeatExpense && repeat) {
      // "Repeat every month": the expense is logged and becomes a monthly bill in one go, so
      // nobody types it twice (Josue's rule). Named after the note, which expenses always have.
      const name = billName(note);
      const next = repeatFrom(day);
      createPayment(
        hid,
        { ...base, categoryId: selectedId },
        { repeat: { name, remind: true, ...next } },
      ).catch(reportWriteError('createPayment'));
      showToast(
        t('cards.addedToBills'),
        t('cards.repeatsNext', { name, date: shortDate(next.nextDate) }),
      );
    } else {
      createEntry(hid, {
        ...base,
        categoryId: isCategory ? selectedId : undefined,
        accountId: isCategory ? undefined : selectedId,
      }).catch(reportWriteError('createEntry'));
    }
    return true;
  }

  /** Clear what was typed for this entry (kind, date and chosen categories stay). */
  function clear() {
    setAmount('');
    setNote('');
    setDirection(null);
    setRepeat(false);
    setPaysBill(true);
    setError(null);
    setPayday(null);
  }

  /** YES / NO before losing a typed amount or note. `then` runs after saving (YES) or clearing (NO). */
  function askToSave(then: () => void) {
    askYesNo({
      title: t('add.saveEntry'),
      message:
        amountCents > 0
          ? t('add.typed', { amount: formatMoney(amountCents), kind: kindLabel })
          : t('add.typedNote', { kind: kindLabel }),
      onNo: () => {
        clear();
        then();
      },
      onYes: () => {
        if (!write()) return; // Something is missing: stay so it can be fixed.
        clear();
        then();
      },
    });
  }

  // Cancel, swipe down, Android back: ask first when an amount or a note is typed.
  const allowLeaving = usePreventRemove(unsaved, ({ repeat }) => askToSave(repeat));

  function switchTo(next: Kind) {
    setKind(next);
    setPayday(null);
    setPaycheckPick(null);
    setRepeat(false);
    setDirection(null);
    setShowAll(false);
    setPickingDate(false);
    setError(null);
  }

  function changeKind(next: Kind) {
    if (next === kind) return;
    if (unsaved) askToSave(() => switchTo(next));
    else switchTo(next);
  }

  function save() {
    // Save can be tapped right over the keyboard (it rides above it while the note is typed):
    // the keyboard closes either way, and one tap saves.
    Keyboard.dismiss();
    if (!write()) {
      warningHaptic();
      // Bring what's missing into view (it can be scrolled off under the number pad); the
      // amount is always in view, so it shakes instead.
      const missing = problem();
      const y =
        missing === NOTE_MISSING
          ? noteY
          : missing === AMOUNT_MISSING || missing === null
            ? null
            : missing === 'bills.whichPick'
              ? whichY
              : missing.startsWith('add.pick') && !missing.startsWith('add.pickPay')
                ? tilesY
                : paycheckY;
      if (y === null) setShake((n) => n + 1);
      else middleRef.current?.scrollTo({ y: Math.max(0, y - space.md), animated: true });
      return;
    }
    successHaptic();
    const savedCents = amountCents;
    const paid = debtAccount
      ? {
          id: debtAccount.id,
          amount: String(amountCents),
          repeat: repeat && !existingRepeat ? repeatFrom(day).nextDate : undefined,
        }
      : null;
    clear();
    allowLeaving();
    // A debt payment is a win: show what it did (mockup 20). Anything else just closes.
    if (paid) {
      router.replace({ pathname: '/debts/[id]/paid', params: paid });
      return;
    }
    // A small reward before closing; the streak counts the day they log (src/lib/streak).
    setDone({ cents: savedCents, streak: logDay(streak ?? EMPTY_STREAK, today).current });
  }

  /** Money as typed: cents only when there are some ("$372 left", "$12.50 over"). */
  const money = (cents: Cents) => formatMoney(cents, { whole: cents % 100 === 0 });
  const monthWord = monthInText(month, 'MMMM');

  /** The live line under the amount: what this entry does, once something is picked. */
  function impactFor(): Impact | null {
    if (!selectedId) return null;
    const cents = done?.cents ?? amountCents;
    if (isCarry) {
      const before = lastMonth ? moneyAvailable(lastMonth) : 0;
      const previous = monthInText(addMonthsToKey(month, -1), 'MMMM');
      return {
        title: t('carry.impactTitle', { month: monthWord }),
        value: money(cents),
        valueColor: 'evergreen',
        caption: existingCarry
          ? t('carry.impactReplace', { amount: money(existingCarry.amountCents), month: monthWord })
          : before > 0
            ? t('carry.impactLastLeft', { month: previous, amount: money(before) })
            : t('carry.impactCaption', { month: monthWord }),
        share: null,
      };
    }
    if (kind === 'expense') {
      const category = categories.find((c) => c.id === selectedId);
      if (!category || monthSummary === undefined) return null;
      const spent = monthSummary?.byCategory?.[selectedId] ?? 0;
      const plan = planForMonth(budgets, month)[selectedId] ?? 0;
      const b = budgetImpact(spent, plan, cents);
      if (b.planCents === null || b.leftCents === null) {
        return {
          title: category.name,
          value: money(b.afterCents),
          caption: t('add.impactNoPlan', { month: monthWord }),
          share: null,
        };
      }
      const look = budgetColors({ plannedCents: b.planCents, actualCents: b.afterCents });
      return {
        title: category.name,
        value:
          b.leftCents > 0
            ? t('add.impactLeft', { amount: money(b.leftCents) })
            : b.leftCents === 0
              ? t('add.impactOnPlan')
              : t('add.impactOver', { amount: money(-b.leftCents) }),
        valueColor: look.text,
        caption: t('add.impactOfPlan', {
          spent: money(b.afterCents),
          plan: money(b.planCents),
          month: monthWord,
        }),
        share: b.share,
        tone: look.bar,
      };
    }
    if (kind === 'income') {
      if (monthSummary === undefined) return null;
      const before = monthSummary?.incomeCents ?? 0;
      return {
        title: t('add.impactIncome', { month: monthWord }),
        value: money(before + cents),
        valueColor: 'evergreen',
        caption: t('add.impactSoFar', { amount: money(before) }),
        share: null,
      };
    }
    if (kind === 'debt') {
      const account = accounts.find((a) => a.id === selectedId);
      if (!account) return null;
      // Dated before the debt was added: its starting amount already holds it (Josue's rule).
      const early = inStartingAmount(account, { date: day });
      const d = debtImpact(account, balanceEntries, type, early ? 0 : cents);
      return {
        title: account.name,
        value: t('add.impactLeft', { amount: money(d.leftCents) }),
        caption: early
          ? t('add.impactInStart', {
              month: monthWord,
              amount: money(account.openingBalanceCents),
            })
          : t('add.impactPaidOff', { percent: Math.round(d.share * 100) }),
        share: d.share,
        tone: 'evergreen',
      };
    }
    const account = accounts.find((a) => a.id === selectedId);
    const goal = selectedId.startsWith(GOAL_PREFIX)
      ? goals.find((g) => `${GOAL_PREFIX}${g.id}` === selectedId)
      : goals.find((g) => g.type === 'save' && !!account && g.accountId === account.id);
    // Dated before the goal was made: its starting amount already holds it (Josue's rule).
    const early = !!account && inStartingAmount(account, { date: day });
    const saved = savingsImpact(account, balanceEntries, type, early ? 0 : cents);
    const startNote =
      early && account
        ? t('add.impactInStart', {
            month: monthWord,
            amount: money(account.openingBalanceCents),
          })
        : null;
    const title = account?.name ?? goal?.name ?? '';
    if (goal && goal.targetCents > 0) {
      const share = saved / goal.targetCents;
      return {
        title,
        value: t('add.impactOfGoal', { saved: money(saved), target: money(goal.targetCents) }),
        valueColor: 'evergreen',
        // "6% of the way there" when the account has the goal's name already.
        caption: startNote
          ? startNote
          : goal.name === title
            ? t('add.impactGoalThere', { percent: Math.min(100, Math.round(share * 100)) })
            : t('add.impactGoalShare', {
                percent: Math.min(100, Math.round(share * 100)),
                goal: goal.name,
              }),
        share,
        tone: 'evergreen',
      };
    }
    return {
      title,
      value: t('add.impactSaved', { amount: money(saved) }),
      valueColor: 'evergreen',
      caption: startNote ?? t('add.impactBalance'),
      share: null,
    };
  }

  /** The round icon for each choice: the category's own, or the kind of account. */
  function tileFor(choice: Choice): PickTile {
    const category = categories.find((c) => c.id === choice.id);
    const account = accounts.find((a) => a.id === choice.id);
    const icon = category
      ? {
          type: kind === 'income' ? ('income' as const) : ('expense' as const),
          icon: category.icon,
          name: category.name,
        }
      : {
          type: kind === 'debt' ? ('debt_payment' as const) : ('savings_deposit' as const),
          accountType: account?.type ?? 'savings',
          name: choice.label,
        };
    // What's left on a debt shows in the live line once it's picked, not under each tile.
    return { id: choice.id, label: choice.label, icon };
  }

  function pick(id: string) {
    setPicked({ ...picked, [kind]: id });
    setPayday(null);
    setPaycheckPick(null);
    setError(null);
  }

  function pickPayday(value: DateKey) {
    setPayday(value);
    setDate(defaultPaidOn(value, today));
    setError(null);
  }

  /** Extra pay (a bonus, overtime): log it as Other income, keeping the amount. */
  function switchToOtherIncome() {
    if (otherIncomeCategory) setPicked({ ...picked, income: otherIncomeCategory.id });
    setPayday(null);
    setError(null);
  }

  /** "Another day": the payday it belongs to, else it's offered as Other income. */
  function anotherDay(value: DateKey) {
    if (!paycheck) return;
    const match = matchPayday(payChoices, value);
    if (match.kind === 'open') {
      setPayday(match.choice.date);
      setDate(value);
      setError(null);
      return;
    }
    if (match.kind === 'received') {
      showNotice({
        title: t('add.alreadyTitle'),
        message: t('add.alreadyBody', { name: paycheck.name, date: shortDate(value) }),
        tone: 'info',
      });
      return;
    }
    showDialog({
      title: t('add.noMatchTitle'),
      message: t('add.noMatchBody', {
        name: paycheck.name,
        often: frequencyLabel(paycheck.frequency).toLowerCase(),
        date: shortDate(value),
      }),
      tone: 'question',
      choice: true,
      dismissible: true,
      confirm: {
        label: t('add.useOtherIncome'),
        onPress: () => {
          // The amount stays; Other income then asks for its note.
          if (otherIncomeCategory) setPicked({ ...picked, income: otherIncomeCategory.id });
          setPayday(null);
          setDate(value);
          setError(null);
        },
      },
      cancel: { label: t('add.pickAPayday') },
    });
  }

  if (!session) return null;

  const impact = impactFor();
  const emptyText =
    kind === 'debt' ? t('add.noDebts') : kind === 'savings' ? t('add.savingsNoGoal') : null;

  return (
    <Screen
      scroll={false}
      backdrop={<KindBackdrop kind={kind} />}
      footer={
        done ? (
          <SavedBadge streak={done.streak} />
        ) : (
          <>
            {error ? (
              <AppText color="overInk" align="center" accessibilityLiveRegion="polite">
                {t(error, { month: monthInText(payMonth, 'MMMM'), name: paycheck?.name ?? '' })}
              </AppText>
            ) : null}
            <Button label={isPayment ? t('add.savePayment') : t('common.save')} onPress={save} />
          </>
        )
      }
    >
      <NavHeader
        title={isPayment ? t('entryTypes.debt_payment') : t('add.newEntry')}
        left={{ label: t('common.cancel'), onPress: () => goBack('/') }}
      />
      <GlassSwitch
        options={KINDS.map((option) => ({ ...option, label: t(option.label) }))}
        value={kind}
        onChange={changeKind}
        accessibilityLabel={t('add.entryType')}
      />
      <LiveAmount
        cents={done?.cents ?? amountCents}
        type={type}
        missing={error === AMOUNT_MISSING}
        shake={shake}
      />

      <ScrollView
        ref={middleRef}
        style={styles.middle}
        contentContainerStyle={styles.middleContent}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        {directions ? (
          <View style={styles.row} accessibilityRole="radiogroup">
            {directions.map((option) => (
              <Chip
                key={option.value}
                label={t(option.label)}
                selected={type === option.value}
                onPress={() => setDirection(option.value)}
              />
            ))}
          </View>
        ) : null}

        {impact ? <ImpactCard impact={impact} /> : null}

        <View onLayout={(e) => setTilesY(e.nativeEvent.layout.y)}>
          {usesCategory ? (
            <CategoryField
              hideLabel
              kind={kind}
              categories={categories}
              value={selectedId}
              onChange={pick}
              renderTrigger={(open) => (
                <PickTiles
                  key={kind}
                  tiles={
                    kind === 'income'
                      ? [
                          ...categoryTiles(choices, isCarry ? undefined : selectedId, 1).map(
                            tileFor,
                          ),
                          {
                            id: CARRY_ID,
                            label: t('carry.tile'),
                            icon: { type: 'carry_over' as const },
                          },
                        ]
                      : categoryTiles(choices, selectedId).map(tileFor)
                  }
                  selectedId={selectedId}
                  onPick={pick}
                  missing={error === 'add.pickCategory'}
                  accessibilityLabel={t('categories2.category')}
                  more={{
                    label: t('add.more'),
                    accessibilityLabel: t('add.moreCategories'),
                    onPress: open,
                  }}
                />
              )}
            />
          ) : (
            <View style={styles.section}>
              <AppText variant="caption" color="inkMuted">
                {t(kind === 'debt' ? 'add.whichDebt' : 'add.whichSavings')}
              </AppText>
              {choices.length === 0 && emptyText ? (
                <AppText variant="caption" color="inkMuted">
                  {emptyText}
                </AppText>
              ) : (
                // Debts all show, with what's left on them; savings show 7, then "More".
                <PickTiles
                  key={kind}
                  tiles={(kind === 'debt' ? choices : shown).map(tileFor)}
                  selectedId={selectedId}
                  onPick={pick}
                  missing={error === 'add.pickDebt' || error === 'add.pickSavings'}
                  accessibilityLabel={t(kind === 'debt' ? 'add.whichDebt' : 'add.whichSavings')}
                  more={
                    kind !== 'debt' && (hasMore || showAll)
                      ? {
                          label: t(showAll ? 'add.less' : 'add.more'),
                          accessibilityLabel: t(showAll ? 'add.showFewer' : 'add.showAll'),
                          onPress: () => setShowAll(!showAll),
                        }
                      : undefined
                  }
                />
              )}
            </View>
          )}
        </View>

        {isPaycheck ? (
          <View onLayout={(e) => setPaycheckY(e.nativeEvent.layout.y)}>
            <PaycheckPicker
              paychecks={paychecks}
              paycheckId={paycheck?.id ?? null}
              onPickPaycheck={(id) => {
                setPaycheckPick(id);
                setPayday(null);
                setError(null);
              }}
              choices={payChoices}
              payday={pickedPayday?.date ?? null}
              onPickPayday={pickPayday}
              paidOn={pickedPayday ? day : null}
              onPickPaidOn={(value) => setDate(value)}
              onAnotherDay={anotherDay}
              month={payMonth}
              today={today}
              missing={
                error === 'add.pickPaycheck'
                  ? 'paycheck'
                  : error === 'add.pickPayday' ||
                      error === 'add.allPaydaysLogged' ||
                      error === 'add.noPaydayYet'
                    ? 'payday'
                    : null
              }
              onOtherIncome={otherIncomeCategory ? switchToOtherIncome : undefined}
            />
          </View>
        ) : paycheckWithoutSchedule ? (
          <NoPaycheckHint />
        ) : null}

        {/* Right under the choices, so the note (needed for an expense) is in view. */}
        <View onLayout={(e) => setNoteY(e.nativeEvent.layout.y)}>
          <TextField
            label={t('add.note')}
            hideLabel
            placeholder={t(
              kind === 'expense'
                ? 'add.noteExpense'
                : noteNeeded
                  ? 'add.noteOtherIncome'
                  : 'add.noteOptional',
            )}
            value={note}
            error={error === NOTE_MISSING}
            maxLength={120}
            returnKeyType="done"
            // Once the keyboard is up and the pad has stepped aside, bring the note into view.
            onFocus={() =>
              setTimeout(
                () =>
                  middleRef.current?.scrollTo({
                    y: Math.max(0, noteY - space.md),
                    animated: true,
                  }),
                300,
              )
            }
            onChangeText={(text) => {
              setNote(text);
              setError(null);
            }}
          />
        </View>

        <View style={styles.row}>
          {/* A paycheck's day is picked with its payday above; money carried over goes on the
              month's 1st. */}
          {isPaycheck || isCarry ? null : (
            <Chip
              icon={
                <CalendarDays
                  size={sizes.iconSmall}
                  color={pickingDate ? colors.white : colors.ink}
                  strokeWidth={sizes.iconStroke}
                />
              }
              label={dateChipLabel(day, today)}
              accessibilityLabel={t('add.dateLabel', { date: dateChipLabel(day, today) })}
              selected={pickingDate}
              onPress={() => setPickingDate(!pickingDate)}
            />
          )}
          {/* Entries always record who logged them (the security rules require it). */}
          <View
            style={styles.byPill}
            accessible
            accessibilityLabel={t('add.loggedBy', { name: myName })}
          >
            <UserRound size={sizes.iconSmall} color={colors.ink} strokeWidth={sizes.iconStroke} />
            <AppText variant="label">{t('add.by', { name: myName })}</AppText>
          </View>
        </View>
        {pickingDate && !isPaycheck && !isCarry ? (
          <DayPicker
            label={t('add.date')}
            value={day}
            today={today}
            days={DAYS_BACK}
            direction="back"
            onChange={(value) => {
              setDate(value);
              setPickingDate(false);
            }}
          />
        ) : null}
        {isPayment && debtAccount ? (
          existingRepeat ? (
            <AppText variant="caption" color="inkMuted">
              {covers && earlier
                ? t('bills.whichHint')
                : covers
                  ? t('add.countsAs', { date: shortDate(covers.nextDate) })
                  : t('add.repeats', { date: shortDate(existingRepeat.nextDate) })}
            </AppText>
          ) : (
            <View style={styles.repeat}>
              <CheckRow
                title={t('add.repeatMonthly')}
                subtitle={t(reminders?.bills === false ? 'add.nextOn' : 'add.remindOn', {
                  date: shortDate(repeatFrom(day).nextDate),
                })}
                checked={repeat}
                onToggle={() => setRepeat(!repeat)}
                checkboxSide="right"
              />
            </View>
          )
        ) : null}
        {canRepeatExpense ? (
          <View style={styles.repeat}>
            <CheckRow
              title={t('add.repeatMonthly')}
              subtitle={t(
                reminders?.bills === false ? 'add.addsToBills' : 'add.addsToBillsRemind',
                {
                  date: shortDate(repeatFrom(day).nextDate),
                },
              )}
              checked={repeat}
              onToggle={() => setRepeat(!repeat)}
              checkboxSide="right"
            />
          </View>
        ) : null}
        {bill ? (
          <View style={styles.repeat}>
            <CheckRow
              title={t('add.paysBill', { name: bill.name })}
              subtitle={t('add.paysBillDue', {
                date: shortDate(earlier && forEarlier === true ? earlier : bill.nextDate),
              })}
              checked={paysBill}
              onToggle={() => setPaysBill(!paysBill)}
              checkboxSide="right"
            />
          </View>
        ) : null}
        {paysItem && earlier ? (
          <View onLayout={(e) => setWhichY(e.nativeEvent.layout.y)}>
            <WhichPayment
              item={paysItem}
              earlier={earlier}
              forEarlier={forEarlier}
              onPick={(value) => {
                setWhichFor({ key: whichKey, earlier: value });
                if (error === 'bills.whichPick') setError(null);
              }}
              missing={error === 'bills.whichPick'}
            />
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.pad, keyboardUp && styles.padAway]}>
        <AmountPad
          value={amount}
          onChange={(value) => {
            setAmount(value);
            setError(null);
          }}
        />
      </View>
    </Screen>
  );
}

/** Whether the phone's keyboard is up (iOS says it a moment earlier, Android once it's up). */
function useKeyboardUp(): boolean {
  const [up, setUp] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () =>
      setUp(true),
    );
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () =>
      setUp(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return up;
}

// Each message outlines its own field in red, so the eye goes straight to what's missing.
const AMOUNT_MISSING: TextKey = 'add.amountMissing';
const NOTE_MISSING: TextKey = 'add.noteMissing';

const styles = StyleSheet.create({
  // Runs to the screen's edges, so the tile row scrolls out at the side; the rest keeps the margins.
  middle: { flex: 1, marginHorizontal: -screenPadding },
  middleContent: { gap: space.md, paddingBottom: space.sm, paddingHorizontal: screenPadding },
  section: { gap: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  pad: { flexShrink: 0 },
  // Kept mounted (what was typed stays), just out of the way while the keyboard is up.
  padAway: { display: 'none' },
  repeat: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  byPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 32,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: colors.track,
    justifyContent: 'center',
  },
});
