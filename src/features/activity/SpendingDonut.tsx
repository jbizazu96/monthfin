import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { AppText, Card } from '@/components';
import { colorKeyFor } from '@/components/iconKeys';
import { donutPath } from '@/features/coach/logic';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { useT } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { chartColors, colors, space } from '@/theme';
import type { Category, Cents } from '@/types';

import { spendingSlices, type SpendingSlice } from './logic';

const SIZE = 200;
const THICKNESS = 40;

/**
 * "Where the money went": a donut of the month's (or, on the calendar, one day's) spending by category (biggest first, each in
 * its category's color), the total in the middle, and a legend with amounts and shares.
 */
export function SpendingDonut({
  categories,
  byCategory,
  title,
}: {
  categories: Pick<Category, 'id' | 'name' | 'icon' | 'kind'>[];
  byCategory: Record<string, Cents>;
  /** Heading; "Where the money went" by default (the calendar's day says "that day"). */
  title?: string;
}) {
  const t = useT();
  const slices = spendingSlices(
    categories
      .filter((category) => category.kind === 'expense')
      .map((category) => ({
        id: category.id,
        name: category.name,
        cents: byCategory[category.id] ?? 0,
        color: colorKeyFor({ icon: category.icon, name: category.name, type: 'expense' }),
      })),
    t('activity.otherCategories'),
  );
  return (
    <DonutCard
      title={title ?? t('activity.whereMoneyWent')}
      center={t('activity.spent')}
      slices={slices}
    />
  );
}

/**
 * A donut card: the slices (from `spendingSlices`), the total in the middle under `center`
 * (left out with large text), and a legend with amounts and shares. Nothing when empty.
 */
export function DonutCard({
  title,
  center,
  slices,
}: {
  title: string;
  center: string;
  slices: SpendingSlice[];
}) {
  const large = useLargeText();
  if (slices.length === 0) return null;
  const total = slices.reduce((sum, slice) => sum + slice.cents, 0);
  const percent = (share: number) => `${Math.round(share * 100)}%`;

  return (
    <Card style={styles.card}>
      <AppText variant="h2" accessibilityRole="header">
        {title}
      </AppText>
      <View
        style={styles.pie}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <Svg width={SIZE} height={SIZE}>
          {slices.map((slice) => (
            <Path
              key={slice.id}
              d={donutPath(slice.start, slice.end, SIZE, THICKNESS)}
              fill={chartColors[slice.color]}
              stroke={colors.card}
              strokeWidth={2}
            />
          ))}
        </Svg>
        {large ? null : (
          <View style={styles.center}>
            <AppText variant="caption" color="inkMuted">
              {center}
            </AppText>
            <AppText variant="h2">{formatMoney(total, { whole: true })}</AppText>
          </View>
        )}
      </View>
      {slices.map((slice) => (
        <View
          key={slice.id}
          style={[styles.row, large && styles.rowLarge]}
          accessible
          accessibilityLabel={`${slice.name}: ${formatMoney(slice.cents, { whole: true })}, ${percent(slice.share)}`}
        >
          <View style={[styles.swatch, { backgroundColor: chartColors[slice.color] }]} />
          <AppText variant="label" style={styles.name}>
            {slice.name}
          </AppText>
          <AppText variant="label">{formatMoney(slice.cents, { whole: true })}</AppText>
          <AppText variant="label" color="inkMuted" style={styles.percent}>
            {percent(slice.share)}
          </AppText>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  pie: { alignSelf: 'center', width: SIZE, height: SIZE, marginVertical: space.sm },
  center: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  rowLarge: { flexWrap: 'wrap' },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  name: { flex: 1 },
  percent: { minWidth: 40, textAlign: 'right' },
});
