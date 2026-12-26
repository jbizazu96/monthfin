import { CalendarX2, Lock } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card } from '@/components';
import { useT } from '@/lib/i18n';
import { monthInText } from '@/lib/money';
import { firstOpenMonth, type HistoryLimits } from '@/lib/plans';
import { colors, radius, sizes, space } from '@/theme';
import type { MonthKey } from '@/types';

import { ProSheet } from './ProSheet';

/**
 * Shown instead of a month that can't be opened: before the person started with MonthFin
 * ("nothing before January 2027"), or older than MonthFin Essential's last 12 months (See plans).
 */
export function HistoryGateCard({
  gate,
  limits,
  onGoTo,
}: {
  gate: 'before-start' | 'pro';
  limits: HistoryLimits;
  /** Show this month instead (the first one that can be opened). */
  onGoTo: (month: MonthKey) => void;
}) {
  const t = useT();
  const [plans, setPlans] = useState(false);
  const first = firstOpenMonth(limits);
  const before = gate === 'before-start';
  const Icon = before ? CalendarX2 : Lock;

  return (
    <Card style={styles.card}>
      <View style={styles.icon}>
        <Icon size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
      </View>
      <AppText variant="h2" align="center" accessibilityRole="header">
        {t(before ? 'history.beforeTitle' : 'history.proTitle')}
      </AppText>
      <AppText color="inkMuted" align="center">
        {before
          ? t('history.beforeBody', {
              month: monthInText(limits.start),
              first: monthInText(first),
            })
          : t('history.proBody')}
      </AppText>
      {before ? null : <Button label={t('history.seePlans')} onPress={() => setPlans(true)} />}
      <Button
        variant={before ? 'primary' : 'text'}
        label={t('history.goTo', { month: monthInText(first) })}
        onPress={() => onGoTo(first)}
      />
      {before ? null : (
        <ProSheet visible={plans} reason={{ kind: 'upgrade' }} onClose={() => setPlans(false)} />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md, alignItems: 'stretch', paddingVertical: space.xxl },
  icon: {
    alignSelf: 'center',
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: colors.mintWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
