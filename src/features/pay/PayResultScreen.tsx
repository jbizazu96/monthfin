import { router, useLocalSearchParams } from 'expo-router';
import { CalendarDays, Clock, ReceiptText } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Money, NavHeader, Screen } from '@/components';
import { AskCoachButton } from '@/features/coach/AskCoachButton';
import { CountUpMoney } from '@/features/home/CountUpMoney';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { formatMoney, payBreakdown } from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { colors, radius, sizes, space } from '@/theme';

import { fromPayParams, payHeadline, payRows, toPayParams, payQuestions } from './logic';
import { t, useT } from '@/lib/i18n';

/**
 * Pay calculator, step 2: the number they didn't type in the green card (an hour for a salary,
 * a year for hourly pay), then the breakdown from an hour to a year. Always "before taxes".
 */
export function PayResultScreen() {
  useT();
  const params = useLocalSearchParams<Record<string, string>>();
  const input = fromPayParams(params);
  const large = useLargeText();

  if (!input) {
    return (
      <Screen>
        <NavHeader
          title={t('pay.yourPay')}
          left={{ label: t('common.back'), onPress: () => goBack('/pay') }}
        />
        <AppText color="inkMuted">{t('pay.typeFirst')}</AppText>
      </Screen>
    );
  }
  const pay = payBreakdown(input);
  const head = payHeadline(input, pay);
  const rows = payRows(input, pay);
  // The green card shows an hour for a salary, a year for hourly pay.
  const HeroIcon = input.basis === 'yearly' ? Clock : CalendarDays;

  return (
    <Screen
      backdrop={<WashBackdrop color={colors.mintWash} />}
      floating={
        <AskCoachButton
          title={t('pay.askCoach')}
          questions={payQuestions({ kind: 'result', input })}
        />
      }
    >
      <NavHeader
        title={t('pay.yourPay')}
        left={{ label: t('common.back'), onPress: () => goBack('/pay') }}
      />

      <Rise order={0}>
        <Card tone="green" style={styles.hero}>
          <HeroGradient />
          <View style={styles.heroTop}>
            <AppText variant="caption" color="onGreenMuted" style={styles.flex}>
              {head.label}
            </AppText>
            <View style={styles.heroIcon} importantForAccessibility="no-hide-descendants">
              <HeroIcon size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
            </View>
          </View>
          <CountUpMoney
            cents={head.cents}
            whole={input.basis === 'hourly'}
            variant="display"
            color="white"
          />
          <AppText variant="caption" color="white">
            {head.sentence}
          </AppText>
        </Card>
      </Rise>

      <Rise order={1}>
        <Card flush>
          <View style={[styles.row, styles.header]}>
            <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
              {t('pay.breakdown')}
            </AppText>
            <View style={[styles.tag, styles.tagGrey]}>
              <AppText variant="small" color="inkMuted">
                {t('pay.beforeTaxes')}
              </AppText>
            </View>
          </View>
          {rows.map((row) => (
            <View
              key={row.label}
              style={[
                styles.row,
                styles.divider,
                row.entered && styles.rowEntered,
                large && styles.rowStacked,
              ]}
              accessible
              accessibilityLabel={t(row.entered ? 'pay.rowLabelEntered' : 'pay.rowLabel', {
                label: row.label,
                amount: formatMoney(row.cents),
              })}
            >
              <View style={[styles.label, !large && styles.flex]}>
                <AppText>{row.label}</AppText>
                {row.entered ? (
                  <View style={[styles.tag, styles.tagMint]}>
                    <AppText variant="small" color="evergreen">
                      {t('pay.youEntered')}
                    </AppText>
                  </View>
                ) : null}
              </View>
              <Money
                cents={row.cents}
                variant="bodyStrong"
                color={row.entered ? 'evergreen' : 'ink'}
              />
            </View>
          ))}
        </Card>
      </Rise>

      <Rise order={2}>
        <Card tone="mint" style={styles.after}>
          <View style={styles.afterTop}>
            <View style={styles.afterIcon} importantForAccessibility="no-hide-descendants">
              <ReceiptText
                size={sizes.icon}
                color={colors.evergreen}
                strokeWidth={sizes.iconStroke}
              />
            </View>
            <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
              {t('pay.afterTaxes')}
            </AppText>
          </View>
          <AppText>{t('pay.afterTaxesBody')}</AppText>
          <Button
            variant="secondary"
            label={t('pay.compareWith')}
            onPress={() => router.push({ pathname: '/pay/compare', params: toPayParams(input) })}
          />
        </Card>
      </Rise>
      {/* Right under "Compare with my paycheck", so both are seen together. */}
      <Button
        variant="dangerText"
        label={t('pay.cancel')}
        accessibilityHint={t('pay.goesHome')}
        onPress={() => router.dismissTo('/')}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { gap: space.sm },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  heroIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.harvest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowEntered: { backgroundColor: colors.mintWash },
  afterTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  afterIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
  tagMint: { backgroundColor: colors.card },
  after: { gap: space.md },
});
