import { router } from 'expo-router';
import {
  CalendarDays,
  Flag,
  Info,
  PiggyBank,
  Repeat,
  Target,
  TrendingDown,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  MoneyInput,
  MonthField,
  NavHeader,
  RowIcon,
  Screen,
  StepTitle,
  TextField,
} from '@/components';
// Its own import: the animation library would load in every test that uses the components.
import { GlassSwitch } from '@/components/GlassSwitch';
import type { IconKey } from '@/components/iconKeys';
import { PickTiles } from '@/features/add/PickTiles';
import { Rise } from '@/features/home/Rise';
import { OnboardingHero } from '@/features/onboarding/OnboardingHero';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { savingsSuggestions } from '@/features/onboarding/goals';
import {
  createGoal,
  reportWriteError,
  useAccounts,
  useBalanceEntries,
  useGoals,
  useRecurring,
} from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import { freeMonthAt, payOffGoalPlan } from '@/features/debts/goalPlan';
import { monthlyPayment } from '@/features/debts/logic';
import {
  addMonthsToKey,
  averagePaid,
  debtBalance,
  formatMoney,
  isDebtAccount,
  monthInText,
  toMonthKey,
} from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import type { Cents, GoalType } from '@/types';
import { t, useT } from '@/lib/i18n';

import { goalNeed } from './logic';

/** Each savings idea's icon on its tile (as on onboarding's goals step). */
const IDEA_ICONS: Record<string, IconKey> = {
  emergency: 'shield',
  vacation: 'plane',
  home: 'house',
  car: 'car',
  education: 'graduation-cap',
};

/** "By when" goes up to 10 years out. */
const MAX_MONTHS = 120;

function goalTypes(): { value: GoalType; label: string }[] {
  return [
    { value: 'save', label: t('goals.saveUp') },
    { value: 'pay_off', label: t('goals.payOffDebt') },
  ];
}

/**
 * New goal (from Goals, or "Set your next goal"): save up for something, or pay off a debt.
 * A savings goal gets its own savings account and a planned monthly amount. Look (Josue's
 * request): a mint wash, a green hero, the kind of goal on a glass switch, numbered steps with
 * icon tiles, a live "Your plan so far" card, and Save goal floating see-through.
 */
export function NewGoalScreen() {
  useT();
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const goals = useGoals(hid) ?? [];
  const accounts = useAccounts(hid) ?? [];
  const entries = useBalanceEntries(hid) ?? [];
  const recurring = useRecurring(hid) ?? [];
  const today = useToday();
  const currentMonth = toMonthKey(new Date());

  const [type, setType] = useState<GoalType>('save');
  const [name, setName] = useState('');
  const [example, setExample] = useState(500000);
  const [target, setTarget] = useState<Cents | null>(null);
  // Nothing is picked for the person (Josue's rule): "By when?" starts empty.
  const [month, setMonth] = useState<string | null>(null);
  // Savings goals: what is already saved for it (required, $0 is fine).
  const [start, setStart] = useState<Cents | null>(null);
  // Savings goals: the month saving starts (required, empty until picked).
  const [startMonth, setStartMonth] = useState<string | null>(null);
  const [debtId, setDebtId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const taken = new Set(goals.map((g) => g.name.trim().toLowerCase()));
  const ideas = savingsSuggestions().filter((s) => !taken.has(s.name.toLowerCase()));
  const payingOff = new Set(goals.filter((g) => g.type === 'pay_off').map((g) => g.accountId));
  const debts = accounts
    .filter(isDebtAccount)
    .map((a) => ({ account: a, balance: Math.max(0, debtBalance(a, entries)) }))
    .filter((d) => d.balance > 0 && !payingOff.has(d.account.id));
  const debt = debts.find((d) => d.account.id === debtId);
  const amount = type === 'save' ? (target ?? 0) : (debt?.balance ?? 0);
  // The goal minus what is already saved, spread over this month through its month (the same
  // number as the goal's page).
  const pace =
    type === 'save' && amount > 0 && month && start !== null && startMonth
      ? goalNeed({ targetCents: amount, targetDate: month, startMonth }, start, currentMonth)
          .monthlyCents
      : 0;

  // Paying off a debt: when it's gone at its pace (what's really been paid lately, else its set
  // payment), and what the month picked needs, so the goal is set knowing both.
  const debtLine = (() => {
    if (type !== 'pay_off' || !debt) return null;
    const { account, balance } = debt;
    const paceCents =
      averagePaid(account, entries, currentMonth) ?? monthlyPayment(account, recurring);
    const paceMonth = freeMonthAt(balance, account.interestRate, paceCents, currentMonth);
    if (paceCents <= 0 || !paceMonth) return null;
    const amount = (cents: Cents) => formatMoney(cents, { whole: true });
    const first = t('debtGoal.newGoalPace', {
      amount: amount(paceCents),
      month: monthInText(paceMonth, 'MMM yyyy'),
    });
    if (!month) return first;
    const plan = payOffGoalPlan({
      balanceCents: balance,
      apr: account.interestRate,
      paceCents,
      paceMonth,
      goalMonth: month,
      currentMonth,
      freeCents: null,
    });
    const goal = monthInText(month, 'MMM yyyy');
    return `${first} ${
      plan.onTrack
        ? t('debtGoal.newGoalOnTrack', { month: goal })
        : t('debtGoal.newGoalNeeds', { month: goal, amount: amount(plan.neededCents) })
    }`;
  })();

  /** Show what's missing; always false. */
  function fail(message: string): false {
    setError(message);
    return false;
  }

  /** Save the goal (no navigation). False, with the reason shown, if something's missing. */
  function write(): boolean {
    if (type === 'save' && !name.trim()) return fail(t('goals.noName'));
    if (type === 'pay_off' && !debt) return fail(t('goals.noDebt'));
    if (amount <= 0) return fail(t('goals.noAmount'));
    if (type === 'save' && start === null) return fail(t('goals.noStart'));
    if (type === 'save' && (start ?? 0) >= amount) return fail(t('goals.startTooBig'));
    if (type === 'save' && !startMonth) return fail(t('goals.noStartMonth'));
    if (!month) return fail(t('goals.noMonth'));
    if (type === 'save' && startMonth && startMonth > month) {
      return fail(t('goals.startAfterEnd'));
    }
    createGoal(
      hid,
      {
        name: type === 'save' ? name : t('goals.payOffName', { name: debt?.account.name ?? '' }),
        type,
        targetCents: amount,
        targetDate: month,
        startMonth: type === 'save' ? (startMonth ?? undefined) : undefined,
        accountId: type === 'pay_off' ? debt?.account.id : undefined,
        monthlyCents: type === 'save' ? pace : undefined,
        startCents: type === 'save' ? (start ?? 0) : undefined,
      },
      today,
    ).catch(reportWriteError('createGoal'));
    return true;
  }

  const dirty =
    type !== 'save' ||
    name.trim() !== '' ||
    target !== null ||
    debtId !== null ||
    start !== null ||
    startMonth !== null ||
    month !== null;
  const allowLeaving = useUnsavedChanges(dirty, write);

  function save() {
    if (!write()) return;
    allowLeaving();
    router.back();
  }

  if (!session) return null;

  const money = (cents: Cents) => formatMoney(cents, { whole: true });
  // "Your plan so far": once the goal has its amount and month (savings) or its debt.
  const planLines: { icon: LucideIcon; text: string; strong?: boolean }[] = [];
  if (type === 'save' && amount > 0 && month) {
    planLines.push({
      icon: Flag,
      text: t('goals.planTarget', { amount: money(amount), month: monthInText(month, 'MMM yyyy') }),
    });
    if (start)
      planLines.push({ icon: PiggyBank, text: t('goals.planSaved', { amount: money(start) }) });
    if (startMonth) {
      planLines.push({
        icon: CalendarDays,
        text: t('goals.planFrom', { month: monthInText(startMonth, 'MMM yyyy') }),
      });
    }
    if (pace > 0) {
      planLines.push({
        icon: Repeat,
        strong: true,
        text: start
          ? t('goals.aMonthAfterStart', { left: money(amount - start), amount: money(pace) })
          : t('goals.aMonth', { amount: money(pace) }),
      });
    }
  } else if (type === 'pay_off' && debt) {
    planLines.push({
      icon: TrendingDown,
      text: t('goals.planDebt', { amount: money(debt.balance) }),
    });
    if (month) {
      planLines.push({
        icon: Flag,
        text: t('goals.planTarget', {
          amount: money(debt.balance),
          month: monthInText(month, 'MMM yyyy'),
        }),
      });
    }
    if (debtLine) planLines.push({ icon: Repeat, strong: true, text: debtLine });
    planLines.push({ icon: Info, text: t('goals.paymentGoesToward') });
  }
  const planName =
    type === 'save' ? name.trim() : debt ? t('goals.payOffName', { name: debt.account.name }) : '';

  return (
    <Screen
      backdrop={<WashBackdrop color={colors.mintWash} />}
      floatFooter
      footer={
        <>
          {error ? (
            <AppText
              color="overInk"
              align="center"
              accessibilityLiveRegion="polite"
              style={styles.footerNote}
            >
              {error}
            </AppText>
          ) : null}
          <Button label={t('goals.saveGoal')} onPress={save} />
        </>
      }
    >
      <NavHeader
        title={t('goals.newTitle')}
        left={{ label: t('common.cancel'), onPress: () => router.back() }}
      />
      <Rise order={0}>
        <OnboardingHero icon={Target} title={t('goals.heroTitle')} intro={t('goals.heroBody')} />
      </Rise>

      <Rise order={1}>
        <GlassSwitch
          options={goalTypes()}
          value={type}
          onChange={(value) => {
            setType(value);
            setError(null);
          }}
          accessibilityLabel={t('goals.goalType')}
        />
      </Rise>

      {type === 'save' ? (
        <>
          <Rise order={2}>
            <View style={styles.section}>
              <StepTitle n={1} title={t('goals.stepWhat')} />
              {ideas.length > 0 ? (
                // The tiles carry their own padding (room for the picked bubble and the red
                // outline): pulled up, so they sit close under the step's title.
                <View style={styles.tiles}>
                  <PickTiles
                    tiles={ideas.map((idea) => ({
                      id: idea.id,
                      label: idea.name,
                      icon: {
                        icon: IDEA_ICONS[idea.id] ?? 'piggy-bank',
                        type: 'savings_deposit',
                        size: 'large',
                      },
                    }))}
                    selectedId={ideas.find((idea) => idea.name === name)?.id}
                    onPick={(id) => {
                      const idea = ideas.find((i) => i.id === id);
                      if (!idea) return;
                      setName(idea.name);
                      setExample(idea.example ?? 500000);
                      setError(null);
                    }}
                    accessibilityLabel={t('goals.stepWhat')}
                  />
                </View>
              ) : null}
              <TextField
                label={t('goals.name')}
                placeholder={t('goals.namePlaceholder')}
                value={name}
                error={error === t('goals.noName')}
                maxLength={60}
                onChangeText={(text) => {
                  setName(text);
                  setError(null);
                }}
              />
            </View>
          </Rise>

          <Rise order={3}>
            <View style={styles.section}>
              <StepTitle n={2} title={t('goals.stepAmount')} />
              <Card style={styles.card}>
                <View style={styles.field}>
                  <AppText variant="label" color="inkMuted">
                    {t('goals.howMuch')}
                  </AppText>
                  <MoneyInput
                    size="field"
                    placeholder={example}
                    cents={target}
                    error={error === t('goals.noAmount')}
                    onChange={(cents) => {
                      setTarget(cents);
                      setError(null);
                    }}
                    accessibilityLabel={t('goals.goalAmount')}
                  />
                </View>
                <View style={styles.field}>
                  <AppText variant="label" color="inkMuted">
                    {t('goals.savedSoFar')}
                  </AppText>
                  <MoneyInput
                    size="field"
                    placeholder={0}
                    cents={start}
                    error={error === t('goals.noStart') || error === t('goals.startTooBig')}
                    onChange={(cents) => {
                      setStart(cents);
                      setError(null);
                    }}
                    accessibilityLabel={t('goals.savedSoFar')}
                  />
                </View>
              </Card>
            </View>
          </Rise>
        </>
      ) : (
        <Rise order={2}>
          <View style={styles.section}>
            <StepTitle n={1} title={t('goals.whichDebt')} />
            {debts.length === 0 ? (
              <Card style={styles.empty}>
                <RowIcon icon={TrendingDown} tint="green" />
                <AppText color="inkMuted" style={styles.flex}>
                  {t('goals.noDebts')}
                </AppText>
              </Card>
            ) : (
              <View style={styles.tiles}>
                <PickTiles
                  tiles={debts.map((d) => ({
                    id: d.account.id,
                    label: d.account.name,
                    subtitle: t('goals.left', { amount: money(d.balance) }),
                    icon: {
                      name: d.account.name,
                      type: 'debt_payment',
                      accountType: d.account.type,
                      size: 'large',
                    },
                  }))}
                  selectedId={debtId ?? undefined}
                  onPick={(id) => {
                    setDebtId(id);
                    setError(null);
                  }}
                  missing={error === t('goals.noDebt')}
                  accessibilityLabel={t('goals.whichDebt')}
                />
              </View>
            )}
          </View>
        </Rise>
      )}

      <Rise order={type === 'save' ? 4 : 3}>
        <View style={styles.section}>
          <StepTitle
            n={type === 'save' ? 3 : 2}
            title={type === 'save' ? t('goals.stepWhen') : t('goals.stepDebtWhen')}
          />
          <Card style={styles.card}>
            {type === 'save' ? (
              <MonthField
                label={t('goals.startMonth')}
                value={startMonth}
                placeholder={t('components.pickMonth')}
                error={error === t('goals.noStartMonth')}
                min={currentMonth}
                max={addMonthsToKey(currentMonth, MAX_MONTHS)}
                onChange={(value) => {
                  setStartMonth(value);
                  setError(null);
                }}
              />
            ) : null}
            <MonthField
              label={t('goals.byWhen')}
              value={month}
              placeholder={t('components.pickMonth')}
              error={error === t('goals.noMonth') || error === t('goals.startAfterEnd')}
              min={addMonthsToKey(currentMonth, 1)}
              max={addMonthsToKey(currentMonth, MAX_MONTHS)}
              onChange={(value) => {
                setMonth(value);
                setError(null);
              }}
            />
          </Card>
        </View>
      </Rise>

      {planLines.length > 0 ? (
        <Rise order={0}>
          <Card style={styles.preview}>
            <View style={styles.previewTop}>
              <RowIcon icon={type === 'save' ? PiggyBank : TrendingDown} tint="green" />
              <View style={styles.flex}>
                <AppText variant="caption" color="inkMuted">
                  {t('goals.planTitle')}
                </AppText>
                {planName ? <AppText variant="bodyStrong">{planName}</AppText> : null}
              </View>
            </View>
            {planLines.map((line) => (
              <View key={line.text} style={styles.previewLine}>
                <line.icon
                  size={sizes.iconSmall}
                  color={line.strong ? colors.evergreen : colors.inkMuted}
                  strokeWidth={sizes.iconStroke}
                />
                <AppText
                  variant={line.strong ? 'bodyStrong' : 'body'}
                  color={line.strong ? 'evergreen' : 'ink'}
                  style={styles.flex}
                >
                  {line.text}
                </AppText>
              </View>
            ))}
          </Card>
        </Rise>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  // A message by the floating button: on its own white card, so the page under it doesn't show through.
  footerNote: {
    alignSelf: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    overflow: 'hidden',
  },
  section: { gap: space.md },
  tiles: { marginTop: -space.md, marginBottom: -space.sm },
  card: { gap: space.lg },
  field: { gap: space.sm },
  empty: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  preview: { gap: space.sm, borderColor: colors.evergreen, borderWidth: 1 },
  previewTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingBottom: space.xs,
  },
  previewLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: space.sm,
  },
  flex: { flex: 1 },
});
