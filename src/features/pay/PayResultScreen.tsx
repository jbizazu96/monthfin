import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Money, NavHeader, Screen } from '@/components';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { formatMoney, payBreakdown } from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { colors, radius, space } from '@/theme';

import { fromPayParams, payHeadline, payRows, toPayParams } from './logic';

/**
 * Pay calculator, step 2: the number they didn't type in the green card (an hour for a salary,
 * a year for hourly pay), then the breakdown from an hour to a year. Always "before taxes".
 */
export function PayResultScreen() {
  const params = useLocalSearchParams<Record<string, string>>();
  const input = fromPayParams(params);
  const large = useLargeText();

  if (!input) {
    return (
      <Screen>
        <NavHeader title="Your pay" left={{ label: 'Back', onPress: () => goBack('/pay') }} />
        <AppText color="inkMuted">Type your pay first.</AppText>
      </Screen>
    );
  }
  const pay = payBreakdown(input);
  const head = payHeadline(input, pay);
  const rows = payRows(input, pay);

  return (
    <Screen>
      <NavHeader title="Your pay" left={{ label: 'Back', onPress: () => goBack('/pay') }} />

      <Card tone="green" style={styles.hero}>
        <AppText variant="caption" color="onGreenMuted">
          {head.label}
        </AppText>
        <Money
          cents={head.cents}
          whole={input.basis === 'hourly'}
          variant="display"
          color="white"
        />
        <AppText variant="caption" color="white">
          {head.sentence}
        </AppText>
      </Card>

      <Card flush>
        <View style={[styles.row, styles.header]}>
          <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
            Pay breakdown
          </AppText>
          <View style={[styles.tag, styles.tagGrey]}>
            <AppText variant="small" color="inkMuted">
              Before taxes
            </AppText>
          </View>
        </View>
        {rows.map((row) => (
          <View
            key={row.label}
            style={[styles.row, styles.divider, large && styles.rowStacked]}
            accessible
            accessibilityLabel={`${row.label}${row.entered ? ', you entered this' : ''}: ${formatMoney(row.cents)}`}
          >
            <View style={[styles.label, !large && styles.flex]}>
              <AppText>{row.label}</AppText>
              {row.entered ? (
                <View style={[styles.tag, styles.tagMint]}>
                  <AppText variant="small" color="evergreen">
                    You entered
                  </AppText>
                </View>
              ) : null}
            </View>
            <Money cents={row.cents} variant="bodyStrong" />
          </View>
        ))}
      </Card>

      <Card tone="mint" style={styles.after}>
        <AppText variant="h2" accessibilityRole="header">
          What about after taxes?
        </AppText>
        <AppText>
          Take-home depends on filing status, deductions like health insurance or a 401(k), and
          state taxes. Your paycheck has the real number.
        </AppText>
        <Button
          variant="secondary"
          label="Compare with my paycheck"
          onPress={() => router.push({ pathname: '/pay/compare', params: toPayParams(input) })}
        />
      </Card>
      {/* Right under "Compare with my paycheck", so both are seen together. */}
      <Button
        variant="text"
        label="Cancel"
        accessibilityHint="Goes back to Home"
        onPress={() => router.dismissTo('/')}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { gap: space.sm },
  flex: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 48,
  },
  rowStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: space.xs },
  header: { paddingVertical: space.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
  label: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  tag: { paddingHorizontal: space.sm, paddingVertical: 2, borderRadius: radius.pill },
  tagGrey: { backgroundColor: colors.track },
  tagMint: { backgroundColor: colors.mintWash },
  after: { gap: space.md },
});
