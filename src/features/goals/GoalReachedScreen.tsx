import { router, useLocalSearchParams } from 'expo-router';
import { Check } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Screen } from '@/components';
import { useGoals, useMonths } from '@/lib/firebase';
import { formatMoney, toMonthKey } from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { colors, sizes, space } from '@/theme';

import { reachedLine, weeksOfSpending } from './logic';
import { t, useT } from '@/lib/i18n';

/** Mockup 23: a savings goal just reached. A small celebration, then on to the next goal. */
export function GoalReachedScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  useT();
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const goals = useGoals(hid);
  const months = useMonths(hid);

  const goal = goals?.find((g) => g.id === id);
  if (!session || !goal) return null;
  const currentMonth = toMonthKey(new Date());
  const weeks = weeksOfSpending(goal.targetCents, months ?? {}, currentMonth);
  const body = [
    reachedLine(goal.targetDate, currentMonth),
    weeks ? t('goals.weeksOfSpending', { count: weeks }) : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Screen
      tone="green"
      footer={
        <>
          <Button
            variant="celebration"
            label={t('goals.setNext')}
            onPress={() => router.replace('/goals/new')}
          />
          <Button
            variant="textOnGreen"
            label={t('goals.backHome')}
            onPress={() => router.dismissTo('/')}
          />
        </>
      }
    >
      <View style={styles.center}>
        <View style={styles.ring} importantForAccessibility="no-hide-descendants">
          <Check size={sizes.icon * 3} color={colors.white} strokeWidth={3} />
        </View>
        <AppText variant="label" color="harvest" style={styles.eyebrow}>
          {t('goals.reachedEyebrow')}
        </AppText>
        <AppText variant="h1" color="white" align="center" accessibilityRole="header">
          {t('goals.reachedTitle', {
            name: goal.name,
            amount: formatMoney(goal.targetCents, { whole: true }),
          })}
        </AppText>
        <AppText color="onGreenMuted" align="center">
          {body}
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.lg,
    paddingTop: space.xxl * 2,
  },
  ring: {
    width: 128,
    height: 128,
    borderRadius: 64,
    borderWidth: 8,
    borderColor: colors.harvest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { letterSpacing: 1.5 },
});
