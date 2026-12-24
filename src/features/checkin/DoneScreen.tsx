import { router, useLocalSearchParams } from 'expo-router';
import { Bell, CalendarCheck, Star } from 'lucide-react-native';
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

import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';

import { checkinBadge, checkinMonth, checkinStreak, nextCheckinLabel } from './logic';
import { DoneMark } from './DoneMark';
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
      backdrop={<WashBackdrop color={colors.mintWash} />}
      footer={
        <>
          <StepDots step={3} />
          <Button label={t('checkin.backHome')} onPress={() => router.dismissTo('/')} />
        </>
      }
    >
      <Rise order={0}>
        <View style={styles.center}>
          <DoneMark />
          <AppText variant="h1" align="center" accessibilityRole="header">
            {t('checkin.isPlanned', { month: formatMonth(plannedMonth, 'MMMM') })}
          </AppText>
          <AppText color="inkMuted" align="center">
            {body}
          </AppText>
        </View>
      </Rise>

      {/* Months checked in without a gap, this one included. */}
      <Rise order={1}>
        <Card tone="green">
          <HeroGradient />
          <View
            style={styles.streak}
            accessible
            accessibilityLabel={`${t('checkin.streakLabel')}: ${t('checkin.streakMonths', { count: streak })}`}
          >
            <View style={styles.streakIcon}>
              <CalendarCheck size={sizes.icon} color={colors.ink} strokeWidth={sizes.iconStroke} />
            </View>
            <View style={styles.flex}>
              <AppText variant="label" color="onGreenMuted">
                {t('checkin.streakLabel')}
              </AppText>
              <AppText variant="h1" color="white">
                {t('checkin.streakMonths', { count: streak })}
              </AppText>
            </View>
          </View>
        </Card>
      </Rise>

      {badge ? (
        <Rise order={2}>
          <InfoCard
            icon={
              <Star size={sizes.iconSmall} color={colors.amberInk} strokeWidth={sizes.iconStroke} />
            }
            iconTone="amber"
            title={t('checkin.newBadge', { title: badge.title })}
            body={badge.body}
          />
        </Rise>
      ) : null}
      <Rise order={badge ? 3 : 2}>
        <InfoCard
          icon={
            <Bell size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
          }
          iconTone="mint"
          title={t('checkin.nextCheckin', { date: nextCheckinLabel(plannedMonth) })}
          body={remindOn ? t('checkin.willRemind') : t('checkin.remindersOff')}
        />
      </Rise>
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
    paddingTop: space.xxl,
    paddingBottom: space.lg,
  },
  streak: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  streakIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    backgroundColor: colors.harvest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  icon: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amber: { backgroundColor: colors.amberWash },
  mint: { backgroundColor: colors.mintWash },
  flex: { flex: 1, gap: 2 },
});
