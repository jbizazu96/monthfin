import { useState } from 'react';
import { useFont } from 'react-native-skia';
import { StyleSheet, View } from 'react-native';
import { BarGroup, CartesianChart } from 'victory-native';

import { useT } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { colors } from '@/theme';

import { barChartLayout } from './barSpacing';
import type { TrendBar } from './logic';

// Inter for the month labels, drawn by Skia (the chart library's graphics engine).
const INTER = require('@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf');

const HEIGHT = 160;

/** Trends: one category's plan (green) and spending (yellow) for each month, oldest on the left. */
export function CategoryTrendChart({ name, bars }: { name: string; bars: TrendBar[] }) {
  const [width, setWidth] = useState(0);
  const font = useFont(INTER, 11);
  const t = useT();
  const top = Math.max(1, ...bars.map((b) => Math.max(b.spent, b.plan)));
  // The chart is a picture; screen readers get the numbers instead.
  const summary = bars
    .map((b) =>
      t('activity.trendMonth', {
        month: b.label,
        spent: formatMoney(b.spent * 100, { whole: true }),
        plan: formatMoney(b.plan * 100, { whole: true }),
      }),
    )
    .join('. ');
  const { chartWidth, side } = barChartLayout(width, bars.length, 0.3, 20);
  return (
    <View
      style={styles.chart}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('activity.trendChartLabel', { name, summary })}
    >
      <View style={[styles.plot, { width: chartWidth }]}>
        <CartesianChart
          data={bars}
          xKey="label"
          yKeys={['plan', 'spent']}
          domain={{ y: [0, top * 1.1] }}
          domainPadding={{ left: side, right: side }}
          xAxis={{ font, labelColor: colors.inkMuted, lineWidth: 0 }}
          yAxis={[{ lineWidth: 0 }]}
          frame={{ lineWidth: 0 }}
        >
          {({ points, chartBounds }) => (
            <BarGroup
              chartBounds={chartBounds}
              betweenGroupPadding={0.3}
              withinGroupPadding={0.15}
              roundedCorners={{ topLeft: 3, topRight: 3 }}
            >
              <BarGroup.Bar points={points.plan} color={colors.evergreen} />
              <BarGroup.Bar points={points.spent} color={colors.harvest} />
            </BarGroup>
          )}
        </CartesianChart>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { height: HEIGHT, alignItems: 'center' },
  // Narrower than the card when there are only a few months (barChartLayout).
  plot: { height: '100%' },
});
