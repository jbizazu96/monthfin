import { router, useLocalSearchParams } from 'expo-router';
import { Info } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Money, NavHeader, Screen } from '@/components';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { compareTakeHome, formatMoney, payBreakdown } from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { colors, radius, sizes, space } from '@/theme';

import { frequencyLabel, fromPayParams, readFrequency } from './logic';

/**
 * Pay calculator, step 4: the share of gross pay they keep, the per-paycheck numbers and
 * take-home a month and an hour. Nothing is saved; Done goes back to Home.
 */
export function PayKeepScreen() {
  const params = useLocalSearchParams<Record<string, string>>();
  const input = fromPayParams(params);
  const takeHome = Number(params.take);
  const large = useLargeText();

  if (!input || !(takeHome > 0)) {
    return (
      <Screen>
        <NavHeader title="What you keep" left={{ label: 'Back', onPress: () => goBack('/pay') }} />
        <AppText color="inkMuted">Type your pay first.</AppText>
      </Screen>
    );
  }
  const frequency = readFrequency(params.freq);
  const kept = compareTakeHome(payBreakdown(input), frequency, takeHome);
  const percent = Math.round(kept.keptShare * 100);
  // The bar can't show more than all of it.
  const share = Math.min(1, kept.keptShare);

  return (
    <Screen footer={<Button label="Done" onPress={() => router.dismissTo('/')} />}>
      <NavHeader title="What you keep" left={{ label: 'Back', onPress: () => goBack('/pay') }} />

      <Card style={styles.gap}>
        <AppText variant="caption" color="inkMuted">
          You keep about
        </AppText>
        <AppText variant="display" color="evergreen">
          {percent}%
        </AppText>
        <AppText variant="caption" color="inkMuted">
          of your gross pay on each paycheck
        </AppText>
        <View
          style={styles.bar}
          accessible
          accessibilityLabel={`Take-home ${percent}%, taxes and deductions ${Math.max(0, 100 - percent)}%`}
        >
          <View style={[styles.takeHome, { flex: share }]} />
          <View style={[styles.taxes, { flex: 1 - share }]} />
        </View>
        <View style={styles.legend} importantForAccessibility="no-hide-descendants">
          <Legend color={colors.evergreen} label="Take-home" />
          <Legend color={colors.harvest} label="Taxes and deductions" />
        </View>
      </Card>

      {kept.moreThanGross ? (
        <Card tone="amber">
          <AppText color="amberInk" accessibilityLiveRegion="polite">
            Your take-home is more than the gross pay from your numbers. Check your hours, rate or
            how often you’re paid.
          </AppText>
        </Card>
      ) : null}

      <Card flush>
        <View style={styles.row}>
          <AppText variant="h2" accessibilityRole="header">
            Per paycheck ({frequencyLabel(frequency).toLowerCase()})
          </AppText>
        </View>
        <Line label="Gross pay" cents={kept.grossCents} large={large} />
        <Line
          label="Taxes and deductions"
          cents={-kept.deductionsCents}
          color="amberInk"
          large={large}
        />
        <Line
          label="Take-home"
          extra=" (you typed)"
          cents={kept.takeHomeCents}
          color="evergreen"
          strong
          large={large}
        />
      </Card>

      <View style={large ? styles.stack : styles.pair}>
        <Card style={[styles.tile, styles.gapSmall]}>
          <AppText variant="caption" color="inkMuted">
            Take-home a month
          </AppText>
          <Money cents={kept.monthlyCents} variant="money" />
        </Card>
        <Card style={[styles.tile, styles.gapSmall]}>
          <AppText variant="caption" color="inkMuted">
            Take-home an hour
          </AppText>
          <Money cents={kept.hourlyCents} variant="money" />
        </Card>
      </View>

      <Card tone="mint" style={styles.note}>
        <Info size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
        <AppText variant="caption" style={styles.flex}>
          MonthFin’s budget only counts the income you log. When a paycheck lands, add it as Income
          with the exact amount.
        </AppText>
      </Card>
    </Screen>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <AppText variant="small" color="inkMuted">
        {label}
      </AppText>
    </View>
  );
}

function Line({
  label,
  extra,
  cents,
  color = 'ink',
  strong,
  large,
}: {
  label: string;
  extra?: string;
  cents: number;
  color?: 'ink' | 'amberInk' | 'evergreen';
  strong?: boolean;
  large: boolean;
}) {
  return (
    <View
      style={[styles.row, styles.divider, large && styles.rowStacked]}
      accessible
      accessibilityLabel={`${label}${extra ?? ''}: ${formatMoney(cents)}`}
    >
      <AppText variant={strong ? 'bodyStrong' : 'body'} style={!large && styles.flex}>
        {label}
        {extra ? (
          <AppText variant="body" color="inkMuted">
            {extra}
          </AppText>
        ) : null}
      </AppText>
      <Money cents={cents} variant="bodyStrong" color={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.xs },
  gapSmall: { gap: 2 },
  flex: { flex: 1 },
  bar: {
    flexDirection: 'row',
    height: 12,
    borderRadius: radius.pill,
    overflow: 'hidden',
    backgroundColor: colors.track,
    marginTop: space.sm,
  },
  takeHome: { backgroundColor: colors.evergreen },
  taxes: { backgroundColor: colors.harvest },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginTop: space.xs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  dot: { width: 10, height: 10, borderRadius: 3 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 48,
  },
  rowStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: space.xs },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
  pair: { flexDirection: 'row', gap: space.md },
  stack: { gap: space.md },
  tile: { flex: 1 },
  note: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
});
