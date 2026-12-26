import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Chip,
  MissingBox,
  MoneyInput,
  MonthField,
  NavHeader,
  Screen,
  SegmentedControl,
  TextField,
} from '@/components';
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
import { space } from '@/theme';
import type { Cents, GoalType } from '@/types';
import { t, useT } from '@/lib/i18n';

import { goalNeed } from './logic';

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
 * A savings goal gets its own savings account and a planned monthly amount.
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

  return (
    <Screen
      footer={
        <>
          {error ? (
            <AppText color="overInk" align="center" accessibilityLiveRegion="polite">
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
      <SegmentedControl
        options={goalTypes()}
        value={type}
        onChange={(value) => {
          setType(value);
          setError(null);
        }}
        accessibilityLabel={t('goals.goalType')}
      />

      {type === 'save' ? (
        <>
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
          {ideas.length > 0 ? (
            <View style={styles.chips}>
              {ideas.map((idea) => (
                <Chip
                  key={idea.id}
                  label={idea.name}
                  selected={name === idea.name}
                  onPress={() => {
                    setName(idea.name);
                    setExample(idea.example ?? 500000);
                    setError(null);
                  }}
                />
              ))}
            </View>
          ) : null}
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
        </>
      ) : debts.length === 0 ? (
        <AppText color="inkMuted">{t('goals.noDebts')}</AppText>
      ) : (
        <View style={styles.field} accessibilityRole="radiogroup">
          <AppText variant="label" color="inkMuted">
            {t('goals.whichDebt')}
          </AppText>
          <MissingBox missing={error === t('goals.noDebt')} style={styles.field}>
            {debts.map((d) => (
              <Chip
                key={d.account.id}
                shape="tile"
                label={d.account.name}
                subtitle={t('goals.left', { amount: formatMoney(d.balance, { whole: true }) })}
                selected={d.account.id === debtId}
                onPress={() => {
                  setDebtId(d.account.id);
                  setError(null);
                }}
              />
            ))}
          </MissingBox>
        </View>
      )}

      {type === 'save' ? (
        <View style={styles.field}>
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
        </View>
      ) : null}
      <View style={styles.field}>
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
      </View>
      {pace > 0 ? (
        <AppText variant="caption" color="evergreen">
          {start
            ? t('goals.aMonthAfterStart', {
                left: formatMoney(amount - start, { whole: true }),
                amount: formatMoney(pace, { whole: true }),
              })
            : t('goals.aMonth', { amount: formatMoney(pace, { whole: true }) })}
        </AppText>
      ) : type === 'pay_off' && debt ? (
        <>
          {debtLine ? (
            <AppText variant="caption" color="evergreen">
              {debtLine}
            </AppText>
          ) : null}
          <AppText variant="caption" color="inkMuted">
            {t('goals.paymentGoesToward')}
          </AppText>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  field: { gap: space.sm },
  flex: { flex: 1 },
});
