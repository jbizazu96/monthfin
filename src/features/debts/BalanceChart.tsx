import { Circle } from 'react-native-skia';
import { StyleSheet, View } from 'react-native';
import { Area, CartesianChart, Line } from 'victory-native';

import { AppText } from '@/components';
import { formatMoney } from '@/lib/money';
import { colors, space } from '@/theme';
import type { Cents } from '@/types';
import { useT } from '@/lib/i18n';

const HEIGHT = 120;

// A type (not an interface) so the chart library accepts it as a plain record.
type Point = { index: number; balance: number };

interface Props {
  /** Balance at the end of each month, oldest first (cents). */
  balances: Cents[];
  /** What the chart shows, for screen readers, e.g. "Car loan balance this year". */
  label: string;
}

/**
 * Mockup 18: a balance line over a soft green area, the latest month marked with a yellow
 * dot, and the first and last balances written underneath.
 */
export function BalanceChart({ balances, label }: Props) {
  const t = useT();
  const data: Point[] = balances.map((cents, index) => ({ index, balance: cents / 100 }));
  const top = Math.max(1, ...data.map((d) => d.balance));
  // Net worth can be below zero; balances never are.
  const bottom = Math.min(0, ...data.map((d) => d.balance));
  const first = balances[0] ?? 0;
  const last = balances[balances.length - 1] ?? 0;
  return (
    <View style={styles.wrap}>
      <View
        style={styles.chart}
        accessible
        accessibilityRole="image"
        accessibilityLabel={t('activity.balanceChart', {
          label,
          first: formatMoney(first, { whole: true }),
          last: formatMoney(last, { whole: true }),
        })}
      >
        <CartesianChart
          data={data}
          xKey="index"
          yKeys={['balance']}
          domain={{ y: [bottom * 1.05, top * 1.05] }}
          xAxis={{ lineWidth: 0 }}
          yAxis={[{ lineWidth: 0 }]}
          frame={{ lineWidth: 0 }}
          padding={{ top: 6, right: 6, bottom: 2, left: 2 }}
        >
          {({ points, chartBounds }) => {
            const end = points.balance[points.balance.length - 1];
            return (
              <>
                <Area points={points.balance} y0={chartBounds.bottom} color={colors.mintWash} />
                <Line points={points.balance} color={colors.evergreen} strokeWidth={2.5} />
                {end && end.y !== null && end.y !== undefined ? (
                  <Circle cx={end.x} cy={end.y} r={5} color={colors.harvest} />
                ) : null}
              </>
            );
          }}
        </CartesianChart>
      </View>
      <View style={styles.ends} importantForAccessibility="no-hide-descendants">
        <AppText variant="caption" color="inkMuted">
          {formatMoney(first, { whole: true })}
        </AppText>
        <AppText variant="caption" color="inkMuted">
          {formatMoney(last, { whole: true })}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  chart: { height: HEIGHT },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
});
