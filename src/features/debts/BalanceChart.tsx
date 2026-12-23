import { Circle, DashPathEffect } from 'react-native-skia';
import { StyleSheet, View } from 'react-native';
import { Area, CartesianChart, Line } from 'victory-native';

import { AppText } from '@/components';
import { formatMoney } from '@/lib/money';
import { colors, space } from '@/theme';
import type { Cents } from '@/types';
import { useT } from '@/lib/i18n';

const HEIGHT = 120;

// A type (not an interface) so the chart library accepts it as a plain record. `balance` is the
// real line (empty after today), `ahead` the dotted one (from today on).
type Point = { index: number; balance: number | null; ahead: number | null };

interface Props {
  /** Balance at the end of each month, oldest first (cents). */
  balances: Cents[];
  /** What the chart shows, for screen readers, e.g. "Car loan balance this year". */
  label: string;
  /**
   * Balances ahead, after the last one (cents, ending at 0): drawn as a dotted line from today,
   * "what's ahead" at the payment picked. Optional.
   */
  ahead?: Cents[];
  /** Under the right end instead of the last amount, e.g. "$0 · Jun 2029". */
  endText?: string;
  /** The whole description for screen readers, instead of "from … to …". */
  accessibilityText?: string;
}

/**
 * Mockup 18: a balance line over a soft green area, the latest month marked with a yellow
 * dot, and the first and last balances written underneath. With `ahead`, a dotted line goes on
 * from that dot down to $0.
 */
export function BalanceChart({ balances, label, ahead = [], endText, accessibilityText }: Props) {
  const t = useT();
  const last = balances.length - 1;
  const data: Point[] = [
    ...balances.map((cents, index) => ({
      index,
      balance: cents / 100,
      // The dotted line starts where the real one ends.
      ahead: index === last && ahead.length > 0 ? cents / 100 : null,
    })),
    ...ahead.map((cents, i) => ({ index: balances.length + i, balance: null, ahead: cents / 100 })),
  ];
  const values = data.flatMap((d) => [d.balance ?? 0, d.ahead ?? 0]);
  const top = Math.max(1, ...values);
  // Net worth can be below zero; balances never are.
  const bottom = Math.min(0, ...values);
  const first = balances[0] ?? 0;
  const now = balances[last] ?? 0;
  return (
    <View style={styles.wrap}>
      <View
        style={styles.chart}
        accessible
        accessibilityRole="image"
        accessibilityLabel={
          accessibilityText ??
          t('activity.balanceChart', {
            label,
            first: formatMoney(first, { whole: true }),
            last: formatMoney(now, { whole: true }),
          })
        }
      >
        <CartesianChart
          data={data}
          xKey="index"
          yKeys={['balance', 'ahead']}
          domain={{ y: [bottom * 1.05, top * 1.05] }}
          xAxis={{ lineWidth: 0 }}
          yAxis={[{ lineWidth: 0 }]}
          frame={{ lineWidth: 0 }}
          padding={{ top: 6, right: 6, bottom: 2, left: 2 }}
          // Room inside the chart for the dot's radius, so it isn't cut when it sits at an edge.
          domainPadding={{ left: 6, right: 6 }}
        >
          {({ points, chartBounds }) => {
            const end = points.balance[last];
            const sofar = points.balance.slice(0, last + 1);
            const next = points.ahead.slice(last);
            return (
              <>
                <Area points={sofar} y0={chartBounds.bottom} color={colors.mintWash} />
                <Line points={sofar} color={colors.evergreen} strokeWidth={2.5} />
                {ahead.length > 0 ? (
                  <Line points={next} color={colors.evergreen} strokeWidth={2}>
                    <DashPathEffect intervals={[6, 6]} />
                  </Line>
                ) : null}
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
          {endText ?? formatMoney(now, { whole: true })}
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
