import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Money, Screen } from '@/components';
import { formatMonth, formatMoney, toDateKey, toMonthKey } from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { colors, space } from '@/theme';
import type { Cents } from '@/types';

import { commitOnboarding } from './commit';
import { useOnboarding } from './OnboardingContext';
import { debtFreeEstimate, goalMonthly, monthPlan } from './plan';

function Line({ label, cents }: { label: string; cents: Cents }) {
  return (
    <View style={styles.line}>
      <AppText variant="caption" color="onGreenMuted">
        {label}
      </AppText>
      <Money cents={cents} whole color="white" variant="label" />
    </View>
  );
}

/** Mockup 9: You're all set. "Go to Home" saves everything in one batch. */
export function ReadyScreen() {
  const session = useHousehold();
  const { draft } = useOnboarding();
  const currentMonth = toMonthKey(new Date());
  const plan = monthPlan(draft, currentMonth);
  const debtFree = debtFreeEstimate(draft.debts, currentMonth);

  function finish() {
    if (!session) return;
    commitOnboarding({
      householdId: session.household.id,
      uid: session.user.uid,
      draft,
      today: toDateKey(new Date()),
    });
    // The auth gate sees "onboarded" and switches to the tabs.
  }

  return (
    <Screen footer={<Button label="Go to Home" onPress={finish} />}>
      <Button variant="text" label="Back" onPress={() => router.back()} style={styles.back} />
      <View style={styles.intro}>
        <AppText variant="label" color="evergreen">
          You’re all set
        </AppText>
        <AppText variant="h1" accessibilityRole="header">
          Here’s your month at a glance
        </AppText>
      </View>

      <Card tone="green" style={styles.hero}>
        <Line label="Expected income" cents={plan.incomeCents} />
        <Line label="Planned spending" cents={plan.spendingCents} />
        <Line label="Debt payments" cents={plan.debtCents} />
        {draft.goals.map((goal) => {
          const cents = goalMonthly(goal, currentMonth);
          return cents > 0 ? <Line key={goal.key} label={goal.name} cents={cents} /> : null;
        })}
        <View style={styles.divider} />
        <View style={styles.line}>
          <AppText variant="bodyStrong" color="onGreenMuted" style={styles.flex}>
            {plan.leftCents >= 0 ? 'Left for everything else' : 'More than you expect to earn'}
          </AppText>
          {/* Planning more than the income shows as a negative amount in red, e.g. -$350. */}
          <Money
            cents={plan.leftCents}
            whole
            color={plan.leftCents >= 0 ? 'harvest' : 'overRed'}
            style={styles.left}
          />
        </View>
      </Card>

      {debtFree ? (
        <Card>
          <AppText variant="bodyStrong">
            {debtFree.month
              ? `Debt-free date: ${formatMonth(debtFree.month, 'MMM yyyy')}`
              : 'Debt-free date: not yet'}
          </AppText>
          <AppText variant="caption" color="inkMuted">
            {debtFree.month
              ? `At ${formatMoney(debtFree.monthlyCents, { whole: true })} a month across ${debtFree.count} ${debtFree.count === 1 ? 'debt' : 'debts'}`
              : 'Payments right now don’t cover the interest. Even a little more each month helps.'}
          </AppText>
        </Card>
      ) : null}

      <Card>
        <AppText variant="bodyStrong">Next: log your first expense</AppText>
        <AppText variant="caption" color="inkMuted">
          Tap the + button on Home. It takes 5 seconds.
        </AppText>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', paddingHorizontal: 0 },
  intro: { gap: space.sm },
  hero: { gap: space.md },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space.md,
  },
  divider: { height: 1, backgroundColor: colors.evergreen700, marginVertical: space.xs },
  flex: { flex: 1 },
  left: { fontSize: 32 },
});
