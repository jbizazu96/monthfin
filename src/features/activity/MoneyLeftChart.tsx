import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { useT } from '@/lib/i18n';
import { formatDate, formatMoney, formatMonth, parseMonthKey } from '@/lib/money';
import { colors, space } from '@/theme';
import type { Cents, MonthKey } from '@/types';

import { MAX_MONTH_SLOT } from './barSpacing';

const HEIGHT = 140;

/**
 * Trends: money left each month as bars, green above zero and red below (drawn with plain
 * views so months below zero hang under the line). Oldest month on the left.
 */
export function MoneyLeftChart({ bars }: { bars: { month: MonthKey; cents: Cents }[] }) {
  const t = useT();
  const large = useLargeText();
  const up = Math.max(0, ...bars.map((b) => b.cents));
  const down = Math.max(0, ...bars.map((b) => -b.cents));
  const scale = up + down || 1;
  const upHeight = down === 0 ? HEIGHT : (HEIGHT * up) / scale;
  const downHeight = HEIGHT - upHeight;
  // The chart is a picture; screen readers get the numbers instead.
  const summary = bars
    .map((b) => `${formatMonth(b.month)}: ${formatMoney(b.cents, { whole: true })}`)
    .join('. ');
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('activity.moneyLeftChart', { summary })}
    >
      <View style={styles.columns}>
        {bars.map((bar) => (
          <View key={bar.month} style={styles.column}>
            <View style={[styles.half, styles.top, { height: upHeight }]}>
              {bar.cents > 0 ? (
                <View
                  style={[styles.bar, styles.green, { height: (upHeight * bar.cents) / (up || 1) }]}
                />
              ) : null}
            </View>
            <View style={styles.zero} />
            <View style={[styles.half, { height: downHeight }]}>
              {bar.cents < 0 ? (
                <View
                  style={[styles.bar, styles.red, { height: (downHeight * -bar.cents) / down }]}
                />
              ) : null}
            </View>
          </View>
        ))}
      </View>
      {/* Month initials; with large text they don't fit twelve across (the label above says the range). */}
      {large ? null : (
        <View style={styles.columns}>
          {bars.map((bar) => (
            <AppText
              key={bar.month}
              variant="small"
              color="inkMuted"
              style={styles.label}
              numberOfLines={1}
            >
              {formatDate(parseMonthKey(bar.month), 'MMMMM').toUpperCase()}
            </AppText>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // A few months stay slim and centered, like the other month charts (barSpacing.ts).
  columns: { flexDirection: 'row', gap: space.xs, justifyContent: 'center' },
  column: { flex: 1, maxWidth: MAX_MONTH_SLOT },
  half: { alignItems: 'center' },
  top: { justifyContent: 'flex-end' },
  bar: { width: '70%', minWidth: 6, borderRadius: 3 },
  green: { backgroundColor: colors.evergreen },
  red: { backgroundColor: colors.overBar },
  zero: { height: 1, backgroundColor: colors.border },
  label: { flex: 1, maxWidth: MAX_MONTH_SLOT, textAlign: 'center', paddingTop: space.xs },
});
