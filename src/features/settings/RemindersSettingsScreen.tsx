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
      <NavHeader title="Reminders" left={{ label: 'Profile', onPress: () => goBack() }} />
      <Card flush>
        <CheckRow
          title="Daily check"
          subtitle={
            dailyWaits
              ? `${timeLabel(settings.dailyHour, settings.dailyMinute)} is in quiet hours, so it comes at ${hourLabel(settings.quietEndHour)}`
              : `${timeLabel(settings.dailyHour, settings.dailyMinute)} · anything spent today?`
          }
          checked={settings.daily}
          onToggle={() => toggle('daily')}
        />
        {settings.daily ? (
          <View style={styles.times} accessibilityRole="radiogroup" accessibilityLabel="Daily time">
            {DAILY_TIMES.map((t) => (
              <Chip
                key={`${t.hour}:${t.minute}`}
                label={timeLabel(t.hour, t.minute)}
                selected={t.hour === settings.dailyHour && t.minute === settings.dailyMinute}
                onPress={() => save({ ...settings, dailyHour: t.hour, dailyMinute: t.minute })}
              />
            ))}
          </View>
        ) : null}
        <CheckRow
          divider
          title="Bill due soon"
          subtitle={`${settings.billDaysBefore} days before each due date`}
          checked={settings.bills}
          onToggle={() => toggle('bills')}
        />
        {settings.bills ? (
          <View
            style={styles.times}
            accessibilityRole="radiogroup"
            accessibilityLabel="Days before"
          >
            {BILL_DAYS_CHOICES.map((days) => (
              <Chip
                key={days}
                label={`${days} days`}
                selected={settings.billDaysBefore === days}
                onPress={() => save({ ...settings, billDaysBefore: days })}
              />
            ))}
          </View>
        ) : null}
        <CheckRow
          divider
          title="Paydays"
          subtitle="On payday: log how much came in"
          checked={settings.paydays}
          onToggle={() => toggle('paydays')}
        />
        <CheckRow
          divider
          title="Payday email"
          subtitle="Also an email on payday at 9 AM. No amounts."
          checked={settings.paydayEmail}
          onToggle={() => toggle('paydayEmail')}
        />
        <CheckRow
          divider
          title="Monthly check-in"
          subtitle={`Next on ${nextCheckinLabel(reminderMonth)}, 7:00 PM`}
          checked={settings.checkin}
          onToggle={() => toggle('checkin')}
        />
        <CheckRow
          divider
          title="Check-in email"
          subtitle="Also an email on the 28th at 7 PM. No amounts."
          checked={settings.checkinEmail}
          onToggle={() => toggle('checkinEmail')}
        />
        <CheckRow
          divider
          title="Wins email"
          subtitle="A kudos email when you earn a win, like reaching a goal. No amounts."
          checked={settings.winsEmail}
          onToggle={() => toggle('winsEmail')}
        />
        <CheckRow
          divider
          title="Over budget heads-up"
          subtitle="At 80% and 100% of a category"
          checked={settings.budgetAlerts}
          onToggle={() => toggle('budgetAlerts')}
        />
        <CheckRow
          divider
          title="Partner activity"
          subtitle={`When someone else logs an expense of ${formatMoney(settings.partnerMinCents, { whole: true })} or more`}
          checked={settings.partner}
          onToggle={() => toggle('partner')}
        />
        {settings.partner ? (
          <View
            style={styles.times}
            accessibilityRole="radiogroup"
            accessibilityLabel="Big expense amount"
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
          title="Quiet hours"
          subtitle={
            settings.quiet ? `${quietLabel(settings)} · reminders wait until it ends` : 'Off'
          }
          checked={settings.quiet}
          onToggle={() => toggle('quiet')}
        />
        {settings.quiet ? (
          <>
            <AppText variant="label" color="inkMuted" style={styles.chipsLabel}>
              Starts
            </AppText>
            <View style={styles.times} accessibilityRole="radiogroup" accessibilityLabel="Starts">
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
              Ends
            </AppText>
            <View style={styles.times} accessibilityRole="radiogroup" accessibilityLabel="Ends">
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
          Notifications are off for MonthFin in your phone’s Settings. Turn them on there to get
          reminders.
        </AppText>
      ) : null}
      <AppText variant="caption" color="inkMuted">
        Each household member sets their own reminders. They never show amounts, so nothing private
        appears on your lock screen. Heads-ups come while MonthFin is open or was used recently;
        partner activity comes even when it’s closed.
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
