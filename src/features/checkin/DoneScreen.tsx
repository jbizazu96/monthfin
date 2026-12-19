import { router, useLocalSearchParams } from 'expo-router';
import { Bell, Check, Star } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Screen } from '@/components';
import { useCheckins, useReminderSettings } from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import {
  addMonthsToKey,
  formatMoney,
  formatMonth,
  isValidMonthKey,
  monthInText,
} from '@/lib/money';
import { DEFAULT_REMINDERS } from '@/lib/notifications';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';

import { checkinBadge, checkinMonth, checkinStreak, nextCheckinLabel } from './logic';
import { StepDots } from './StepDots';
import { t, useT } from '@/lib/i18n';

/** Mockup 17: the plan is saved. A small celebration, the streak, and when the next one is. */
export function DoneScreen() {
  useT();
  const params = useLocalSearchParams<{ month?: string; keep?: string }>();
  const today = useToday();
  const month = params.month && isValidMonthKey(params.month) ? params.month : checkinMonth(today);
  const keep = Number(params.keep) || 0;
  const session = useHousehold();
  const checkins = useCheckins(session?.household.id ?? '');
  const reminders = useReminderSettings(session?.user.uid ?? '');

  if (!session) return null;
  const plannedMonth = addMonthsToKey(month, 1);
  const nextName = monthInText(plannedMonth, 'MMMM');
  // The check-in just saved counts even if the list hasn't caught up yet.
  const streak = checkinStreak([...(checkins ?? []), month], month);
  const badge = checkinBadge(streak);
  const remindOn = (reminders ?? DEFAULT_REMINDERS).checkin;

  const body = [
    streak > 1 ? t('checkin.inARow', { count: streak }) : t('checkin.firstDone'),
    keep > 0
      ? t('checkin.keepGoal', { month: nextName, amount: formatMoney(keep, { whole: true }) })
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Screen
      footer={
        <>
          <StepDots step={3} />
          <Button label={t('checkin.backHome')} onPress={() => router.dismissTo('/')} />
        </>
      }
    >
      <View style={styles.center}>
        <View style={styles.halo} importantForAccessibility="no-hide-descendants">
          <View style={[styles.spark, styles.sparkA]} />
          <View style={[styles.spark, styles.sparkB]} />
          <View style={[styles.spark, styles.sparkC]} />
          <View style={styles.circle}>
            <Check size={sizes.icon * 2.2} color={colors.harvest} strokeWidth={3} />
          </View>
        </View>
        <AppText variant="h1" align="center" accessibilityRole="header">
          {t('checkin.isPlanned', { month: formatMonth(plannedMonth, 'MMMM') })}
        </AppText>
        <AppText color="inkMuted" align="center">
          {body}
        </AppText>
      </View>

      {badge ? (
        <InfoCard
          icon={
            <Star size={sizes.iconSmall} color={colors.amberInk} strokeWidth={sizes.iconStroke} />
          }
          iconTone="amber"
          title={t('checkin.newBadge', { title: badge.title })}
          body={badge.body}
        />
      ) : null}
      <InfoCard
        icon={
          <Bell size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
        }
        iconTone="mint"
        title={t('checkin.nextCheckin', { date: nextCheckinLabel(plannedMonth) })}
        body={remindOn ? t('checkin.willRemind') : t('checkin.remindersOff')}
      />
    </Screen>
  );
}

function InfoCard({
  icon,
  iconTone,
  title,
  body,
}: {
  icon: ReactNode;
  iconTone: 'amber' | 'mint';
  title: string;
  body: string;
}) {
  return (
    <Card style={styles.card}>
      <View
        style={[styles.icon, iconTone === 'amber' ? styles.amber : styles.mint]}
        importantForAccessibility="no-hide-descendants"
      >
        {icon}
      </View>
      <View style={styles.flex} accessible accessibilityLabel={`${title}. ${body}`}>
        <AppText variant="bodyStrong">{title}</AppText>
        <AppText variant="caption" color="inkMuted">
          {body}
        </AppText>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  center: {
    alignItems: 'center',
    gap: space.md,
    paddingTop: space.xxl * 2,
    paddingBottom: space.lg,
  },
  halo: {
    width: 152,
    height: 152,
    borderRadius: 76,
    backgroundColor: colors.mintWash,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.md,
  },
  circle: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: colors.evergreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spark: { position: 'absolute', borderRadius: radius.pill },
  sparkA: { width: 12, height: 12, top: 18, left: 4, backgroundColor: colors.harvest },
  sparkB: { width: 9, height: 9, top: 30, right: 2, backgroundColor: colors.evergreen },
  sparkC: { width: 13, height: 13, bottom: 18, right: 6, backgroundColor: colors.harvest },
  card: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  icon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amber: { backgroundColor: colors.amberWash },
  mint: { backgroundColor: colors.mintWash },
  flex: { flex: 1, gap: 2 },
});
