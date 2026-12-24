import { router, useLocalSearchParams } from 'expo-router';
import { CalendarDays, Clock, Info, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Money, NavHeader, Screen } from '@/components';
import { AskCoachButton } from '@/features/coach/AskCoachButton';
import { CountUpMoney } from '@/features/home/CountUpMoney';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { compareTakeHome, formatMoney, payBreakdown } from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { colors, radius, sizes, space } from '@/theme';

import { frequencyLabel, fromPayParams, readFrequency, payQuestions } from './logic';
import { t, useT } from '@/lib/i18n';

/**
 * Pay calculator, step 4: the share of gross pay they keep, the per-paycheck numbers and
 * take-home a month and an hour. Nothing is saved; Done goes back to Home.
 */
export function PayKeepScreen() {
  useT();
  const params = useLocalSearchParams<Record<string, string>>();
  const input = fromPayParams(params);
  const takeHome = Number(params.take);
  const large = useLargeText();

  if (!input || !(takeHome > 0)) {
    return (
      <Screen>
        <NavHeader
          title={t('pay.keepTitle')}
          left={{ label: t('common.back'), onPress: () => goBack('/pay') }}
        />
        <AppText color="inkMuted">{t('pay.typeFirst')}</AppText>
      </Screen>
    );
  }
  const frequency = readFrequency(params.freq);
  const kept = compareTakeHome(payBreakdown(input), frequency, takeHome);
  const percent = Math.round(kept.keptShare * 100);
  // The bar can't show more than all of it.
  const share = Math.min(1, kept.keptShare);

  return (
    <Screen
      floatFooter
      backdrop={<WashBackdrop color={colors.mintWash} />}
      floating={
        <AskCoachButton
          title={t('pay.askCoach')}
          questions={payQuestions({ kind: 'keep', kept })}
        />
      }
      footer={<Button label={t('pay.done')} onPress={() => router.dismissTo('/')} />}
    >
      <NavHeader
        title={t('pay.keepTitle')}
        left={{ label: t('common.back'), onPress: () => goBack('/pay') }}
      />

      <Rise order={0}>
        <Card tone="green" style={styles.gap}>
          <HeroGradient />
          <AppText variant="caption" color="onGreenMuted">
            {t('pay.keepAbout')}
          </AppText>
          <AppText variant="display" color="white">
            {t('pay.percent', { percent })}
          </AppText>
          <AppText variant="caption" color="onGreenMuted">
            {t('pay.ofGross')}
          </AppText>
          <View
            style={styles.bar}
            accessible
            accessibilityLabel={t('pay.barLabel', {
              kept: percent,
              taxes: Math.max(0, 100 - percent),
            })}
          >
            <View style={[styles.takeHome, { flex: share }]} />
            <View style={[styles.taxes, { flex: 1 - share }]} />
          </View>
          <View style={styles.legend} importantForAccessibility="no-hide-descendants">
            <Legend color={colors.onGreenMuted} label={t('pay.takeHome')} />
            <Legend color={colors.harvest} label={t('pay.taxes')} />
          </View>
        </Card>
      </Rise>

      {kept.moreThanGross ? (
        <Card tone="amber">
          <AppText color="amberInk" accessibilityLiveRegion="polite">
            {t('pay.moreThanGross')}
          </AppText>
        </Card>
      ) : null}

      <Rise order={1}>
        <Card flush>
          <View style={styles.row}>
            <AppText variant="h2" accessibilityRole="header">
              {t('pay.perPaycheck', { often: frequencyLabel(frequency).toLowerCase() })}
            </AppText>
          </View>
          <Line label={t('pay.gross')} cents={kept.grossCents} large={large} />
          <Line
            label={t('pay.taxes')}
            cents={-kept.deductionsCents}
            color="amberInk"
            large={large}
          />
          <Line
            label={t('pay.takeHome')}
            extra={t('pay.youTyped')}
            cents={kept.takeHomeCents}
            color="evergreen"
            strong
            large={large}
          />
        </Card>
      </Rise>

      <Rise order={2}>
        <View style={large ? styles.stack : styles.pair}>
          <Tile icon={CalendarDays} label={t('pay.aMonth')} cents={kept.monthlyCents} />
          <Tile icon={Clock} label={t('pay.anHourKept')} cents={kept.hourlyCents} />
        </View>
      </Rise>

      <Rise order={3}>
        <Card tone="mint" style={styles.note}>
          <View style={styles.noteIcon}>
            <Info size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
          </View>
          <AppText variant="caption" style={styles.flex}>
            {t('pay.logNote')}
          </AppText>
        </Card>
      </Rise>
    </Screen>
  );
}

/** Take-home a month or an hour: a round icon, the label and the amount counting up. */
function Tile({ icon: Icon, label, cents }: { icon: LucideIcon; label: string; cents: number }) {
  return (
    <Card style={[styles.tile, styles.gapSmall]}>
      <View style={styles.tileIcon} importantForAccessibility="no-hide-descendants">
        <Icon size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
      </View>
      <AppText variant="caption" color="inkMuted">
        {label}
      </AppText>
      <CountUpMoney cents={cents} variant="money" />
    </Card>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <AppText variant="small" color="onGreenMuted">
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
    backgroundColor: colors.evergreen700,
    marginTop: space.sm,
  },
  takeHome: { backgroundColor: colors.onGreenMuted },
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
  note: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
  noteIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.mintWash,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.xs,
  },
});
