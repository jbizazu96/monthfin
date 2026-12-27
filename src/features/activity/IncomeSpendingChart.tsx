import { useState } from 'react';
import { useFont } from 'react-native-skia';
import { StyleSheet, View } from 'react-native';
import { BarGroup, CartesianChart } from 'victory-native';

import { useT } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { colors } from '@/theme';

import { barChartLayout } from './barSpacing';
import type { ChartBar } from './logic';

// Inter for the month labels, drawn by Skia (the chart library's graphics engine).
const INTER = require('@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf');

const HEIGHT = 160;

/** Mockup 13: income (green) and spending (yellow) bars for each month, oldest on the left. */
export function IncomeSpendingChart({ bars }: { bars: ChartBar[] }) {
  const [width, setWidth] = useState(0);
  const font = useFont(INTER, 11);
  const t = useT();
  const top = Math.max(1, ...bars.map((b) => Math.max(b.income, b.spent)));
  // The chart is a picture; screen readers get the numbers instead.
  const summary = bars
    .map((b) =>
      t('activity.chartMonth', {
        month: b.label,
        income: formatMoney(b.income * 100, { whole: true }),
        spent: formatMoney(b.spent * 100, { whole: true }),
      }),
    )
    .join('. ');
  const { chartWidth, side } = barChartLayout(width, bars.length, 0.35, 28);
  return (
    <View
      style={styles.chart}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('activity.chartLabel', { summary })}
    >
      <View style={[styles.plot, { width: chartWidth }]}>
        <CartesianChart
          data={bars}
          xKey="label"
          yKeys={['income', 'spent']}
          domain={{ y: [0, top * 1.1] }}
          domainPadding={{ left: side, right: side }}
          xAxis={{ font, labelColor: colors.inkMuted, lineWidth: 0 }}
          yAxis={[{ lineWidth: 0 }]}
          frame={{ lineWidth: 0 }}
        >
          {({ points, chartBounds }) => (
            <BarGroup
              chartBounds={chartBounds}
              betweenGroupPadding={0.35}
              withinGroupPadding={0.15}
              roundedCorners={{ topLeft: 4, topRight: 4 }}
            >
              <BarGroup.Bar points={points.income} color={colors.evergreen} />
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
