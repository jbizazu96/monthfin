import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Card, CheckRow, Chip, LoadingScreen, NavHeader, Screen } from '@/components';
import {
  reportWriteError,
  resetAlertRecord,
  saveReminderSettings,
  useReminderSettings,
} from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import { addMonthsToKey, formatMoney } from '@/lib/money';
import {
  BILL_DAYS_CHOICES,
  DEFAULT_REMINDERS,
  hourLabel,
  inQuietHours,
  quietLabel,
  requestNotificationPermission,
} from '@/lib/notifications';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { space } from '@/theme';
import type { ReminderSettings } from '@/types';

import { CHECKIN_REMINDER_DAY, nextCheckinLabel } from '@/features/checkin/logic';

import { DAILY_TIMES, timeLabel } from './logic';
import { t, useT } from '@/lib/i18n';

type Toggle =
  | 'daily'
  | 'bills'
  | 'checkin'
  | 'checkinEmail'
  | 'winsEmail'
  | 'paydays'
  | 'paydayEmail'
  | 'budgetAlerts'
  | 'partner'
  | 'quiet';

const PARTNER_AMOUNTS = [5000, 10000, 25000, 50000];
const QUIET_STARTS = [21, 22, 23];
const QUIET_ENDS = [6, 7, 8, 9];

/**
 * Mockup 31: Reminders. Each switch saves right away, like a phone's settings, so there is
 * nothing to "save" when leaving. Each household member sets their own.
 */
export function RemindersSettingsScreen() {
  useT();
  const session = useHousehold();
  const uid = session?.user.uid ?? '';
  const saved = useReminderSettings(uid);
  const today = useToday();
  const [blocked, setBlocked] = useState(false);

  if (!session) return null;
  if (saved === undefined) return <LoadingScreen />;
  const settings = saved ?? DEFAULT_REMINDERS;

  function save(next: ReminderSettings) {
    // Not awaited: works offline. Scheduled reminders follow on their own (useReminderSync).
    saveReminderSettings(uid, next).catch(reportWriteError('saveReminderSettings'));
  }

  async function toggle(key: Toggle) {
    const turningOn = !settings[key];
    save({ ...settings, [key]: turningOn });
    // Turned back on: start from where things are, without a burst of old heads-ups.
    if (key === 'budgetAlerts' && turningOn) {
      resetAlertRecord(uid).catch(reportWriteError('resetAlertRecord'));
    }
    if (turningOn && key !== 'quiet') {
      // The first reminder turned on asks the phone for permission; say so if it's blocked.
      setBlocked(!(await requestNotificationPermission()));
    }
  }

  // The next check-in reminder: the 28th of this month, or of next month once that has passed.
  const thisMonth = today.slice(0, 7);
  const reminderMonth =
    Number(today.slice(8, 10)) < CHECKIN_REMINDER_DAY ? thisMonth : addMonthsToKey(thisMonth, 1);
  const dailyWaits = inQuietHours(settings.dailyHour, settings);

  return (
    <Screen>
      <NavHeader
        title={t('remindersScreen.title')}
        left={{ label: t('remindersScreen.profile'), onPress: () => goBack() }}
      />
      <Card flush>
        <CheckRow
          title={t('remindersScreen.daily')}
          subtitle={
            dailyWaits
              ? t('remindersScreen.dailyQuiet', {
                  time: timeLabel(settings.dailyHour, settings.dailyMinute),
                  end: hourLabel(settings.quietEndHour),
                })
              : t('remindersScreen.dailySub', {
                  time: timeLabel(settings.dailyHour, settings.dailyMinute),
                })
          }
          checked={settings.daily}
          onToggle={() => toggle('daily')}
        />
        {settings.daily ? (
          <View
            style={styles.times}
            accessibilityRole="radiogroup"
            accessibilityLabel={t('remindersScreen.dailyTime')}
          >
            {DAILY_TIMES.map((time) => (
              <Chip
                key={`${time.hour}:${time.minute}`}
                label={timeLabel(time.hour, time.minute)}
                selected={time.hour === settings.dailyHour && time.minute === settings.dailyMinute}
                onPress={() =>
                  save({ ...settings, dailyHour: time.hour, dailyMinute: time.minute })
                }
              />
            ))}
          </View>
        ) : null}
        <CheckRow
          divider
          title={t('remindersScreen.bills')}
          subtitle={t('remindersScreen.billsSub', { count: settings.billDaysBefore })}
          checked={settings.bills}
          onToggle={() => toggle('bills')}
        />
        {settings.bills ? (
          <View
            style={styles.times}
            accessibilityRole="radiogroup"
            accessibilityLabel={t('remindersScreen.daysBefore')}
          >
            {BILL_DAYS_CHOICES.map((days) => (
              <Chip
                key={days}
                label={t('remindersScreen.days', { count: days })}
                selected={settings.billDaysBefore === days}
                onPress={() => save({ ...settings, billDaysBefore: days })}
              />
            ))}
          </View>
        ) : null}
        <CheckRow
          divider
          title={t('remindersScreen.paydays')}
          subtitle={t('remindersScreen.paydaysSub')}
          checked={settings.paydays}
          onToggle={() => toggle('paydays')}
        />
        <CheckRow
          divider
          title={t('remindersScreen.paydayEmail')}
          subtitle={t('remindersScreen.paydayEmailSub')}
          checked={settings.paydayEmail}
          onToggle={() => toggle('paydayEmail')}
        />
        <CheckRow
          divider
          title={t('remindersScreen.checkin')}
          subtitle={t('remindersScreen.checkinSub', {
            date: nextCheckinLabel(reminderMonth),
            time: timeLabel(19, 0),
          })}
          checked={settings.checkin}
          onToggle={() => toggle('checkin')}
        />
        <CheckRow
          divider
          title={t('remindersScreen.checkinEmail')}
          subtitle={t('remindersScreen.checkinEmailSub')}
          checked={settings.checkinEmail}
          onToggle={() => toggle('checkinEmail')}
        />
        <CheckRow
          divider
          title={t('remindersScreen.winsEmail')}
          subtitle={t('remindersScreen.winsEmailSub')}
          checked={settings.winsEmail}
          onToggle={() => toggle('winsEmail')}
        />
        <CheckRow
          divider
          title={t('remindersScreen.budget')}
          subtitle={t('remindersScreen.budgetSub')}
          checked={settings.budgetAlerts}
          onToggle={() => toggle('budgetAlerts')}
        />
        <CheckRow
          divider
          title={t('remindersScreen.partner')}
          subtitle={t('remindersScreen.partnerSub', {
            amount: formatMoney(settings.partnerMinCents, { whole: true }),
          })}
          checked={settings.partner}
          onToggle={() => toggle('partner')}
        />
        {settings.partner ? (
          <View
            style={styles.times}
            accessibilityRole="radiogroup"
            accessibilityLabel={t('remindersScreen.bigExpense')}
          >
            {PARTNER_AMOUNTS.map((cents) => (
              <Chip
                key={cents}
                label={formatMoney(cents, { whole: true })}
                selected={settings.partnerMinCents === cents}
                onPress={() => save({ ...settings, partnerMinCents: cents })}
              />
            ))}
          </View>
        ) : null}
      </Card>

      <Card flush>
        <CheckRow
          title={t('remindersScreen.quiet')}
          subtitle={
            settings.quiet
              ? t('remindersScreen.quietSub', { range: quietLabel(settings) })
              : t('remindersScreen.off')
          }
          checked={settings.quiet}
          onToggle={() => toggle('quiet')}
        />
        {settings.quiet ? (
          <>
            <AppText variant="label" color="inkMuted" style={styles.chipsLabel}>
              {t('remindersScreen.starts')}
            </AppText>
            <View
              style={styles.times}
              accessibilityRole="radiogroup"
              accessibilityLabel={t('remindersScreen.starts')}
            >
              {QUIET_STARTS.map((hour) => (
                <Chip
                  key={hour}
                  label={hourLabel(hour)}
                  selected={settings.quietStartHour === hour}
                  onPress={() => save({ ...settings, quietStartHour: hour })}
                />
              ))}
            </View>
            <AppText variant="label" color="inkMuted" style={styles.chipsLabel}>
              {t('remindersScreen.ends')}
            </AppText>
            <View
              style={styles.times}
              accessibilityRole="radiogroup"
              accessibilityLabel={t('remindersScreen.ends')}
            >
              {QUIET_ENDS.map((hour) => (
                <Chip
                  key={hour}
                  label={hourLabel(hour)}
                  selected={settings.quietEndHour === hour}
                  onPress={() => save({ ...settings, quietEndHour: hour })}
                />
              ))}
            </View>
          </>
        ) : null}
      </Card>
      {blocked ? (
        <AppText color="amberInk" accessibilityLiveRegion="polite">
          {t('remindersScreen.blocked')}
        </AppText>
      ) : null}
      <AppText variant="caption" color="inkMuted">
        {t('remindersScreen.note')}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  chipsLabel: { paddingHorizontal: space.lg },
  times: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingBottom: space.md,
  },
});
