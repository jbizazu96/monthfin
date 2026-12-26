import {
  Bell,
  BellOff,
  CalendarCheck,
  Clock,
  Gauge,
  Mail,
  Moon,
  Receipt,
  ShieldCheck,
  Trophy,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react-native';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Linking, StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  CheckRow,
  Chip,
  LoadingScreen,
  NavHeader,
  RowIcon,
  Screen,
} from '@/components';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { useLargeText } from '@/lib/hooks/useLargeText';
import {
  reportWriteError,
  resetAlertRecord,
  saveReminderSettings,
  useRecurring,
  useReminderSettings,
  useStreak,
} from '@/lib/firebase';
import { showDialog, showNotice } from '@/lib/dialog';
import { reminderInputs } from '@/features/paydays/logic';
import { loggedToday } from '@/lib/streak';
import { useToday } from '@/lib/hooks/useToday';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import { addMonthsToKey, formatMoney } from '@/lib/money';
import {
  BILL_DAYS_CHOICES,
  DEFAULT_REMINDERS,
  hourLabel,
  inQuietHours,
  notificationsAllowed,
  quietLabel,
  refreshReminders,
  requestNotificationPermission,
} from '@/lib/notifications';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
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

/** What the green card counts: every reminder and email that can be on (not quiet hours). */
const COUNTED: Toggle[] = [
  'daily',
  'bills',
  'paydays',
  'checkin',
  'budgetAlerts',
  'partner',
  'paydayEmail',
  'checkinEmail',
  'winsEmail',
];

/** Reminders that come as notifications on this phone (they need its permission). */
const PHONE: Toggle[] = ['daily', 'bills', 'paydays', 'checkin', 'budgetAlerts', 'partner'];
const EMAILS: Toggle[] = ['paydayEmail', 'checkinEmail', 'winsEmail'];

const PARTNER_AMOUNTS = [5000, 10000, 25000, 50000];
const QUIET_STARTS = [21, 22, 23];
const QUIET_ENDS = [6, 7, 8, 9];

/**
 * Mockup 31: Reminders. Each switch saves right away, like a phone's settings, so there is
 * nothing to "save" when leaving. Each household member sets their own.
 */
export function RemindersSettingsScreen() {
  useT();
  const large = useLargeText();
  const session = useHousehold();
  const uid = session?.user.uid ?? '';
  const saved = useReminderSettings(uid);
  const today = useToday();
  const recurring = useRecurring(session?.household.id ?? '');
  const logged = loggedToday(useStreak(uid), today);
  const [blocked, setBlocked] = useState(false);
  const [activating, setActivating] = useState(false);
  // Something was checked or unchecked since the page opened (or since Activate): leaving asks
  // whether to activate first (Josue's rule).
  const [changed, setChanged] = useState(false);
  const activateRef = useRef<(() => Promise<void>) | null>(null);

  // Check the phone's permission when the page opens and when MonthFin comes back from the
  // phone's Settings, so the amber card says the truth.
  const phoneOn = saved ? PHONE.some((key) => saved[key]) : false;
  const check = useCallback(() => {
    if (!phoneOn) {
      setBlocked(false);
      return;
    }
    notificationsAllowed()
      .then((allowed) => setBlocked(!allowed))
      .catch(() => undefined);
  }, [phoneOn]);
  useFocusEffect(check);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => sub.remove();
  }, [check]);
  // Back, a swipe or Android's back after a change: "Activate your reminders?" YES activates
  // (its answer shows on the page underneath), NO just leaves; the choices are saved either way.
  useUnsavedChanges(
    changed,
    () => {
      void activateRef.current?.();
      return true;
    },
    { title: t('remindersScreen.leaveTitle'), message: t('remindersScreen.leaveBody') },
  );

  if (!session) return null;
  if (saved === undefined) return <LoadingScreen />;
  const settings = saved ?? DEFAULT_REMINDERS;

  /** `phone`: it changes what this phone sends, so leaving asks to activate (emails don't). */
  function save(next: ReminderSettings, phone = true) {
    if (phone) setChanged(true);
    // Not awaited: works offline. Scheduled reminders follow on their own (useReminderSync).
    saveReminderSettings(uid, next).catch(reportWriteError('saveReminderSettings'));
  }

  /** Schedule this phone's reminders again now, with these choices. */
  function reschedule(next: ReminderSettings): Promise<void> {
    const { bills, paydays } = reminderInputs(recurring ?? []);
    return refreshReminders(next, bills, paydays, logged);
  }

  async function toggle(key: Toggle) {
    const turningOn = !settings[key];
    const next = { ...settings, [key]: turningOn };
    save(next, !EMAILS.includes(key));
    // Turned back on: start from where things are, without a burst of old heads-ups.
    if (key === 'budgetAlerts' && turningOn) {
      resetAlertRecord(uid).catch(reportWriteError('resetAlertRecord'));
    }
    if (turningOn && key !== 'quiet' && !EMAILS.includes(key)) {
      // A phone reminder turned on asks the phone for permission; say so if it's blocked. Once
      // allowed, schedule again (the sync that ran with the save found no permission yet).
      const allowed = await requestNotificationPermission().catch(() => false);
      setBlocked(!allowed);
      if (allowed) reschedule(next).catch(reportWriteError('refreshReminders'));
    }
  }

  /** Activate: ask the phone if needed, then set every reminder that is checked, right now. */
  activateRef.current = activate;
  async function activate() {
    setChanged(false);
    setActivating(true);
    const allowed = await requestNotificationPermission().catch(() => false);
    if (!allowed) {
      setActivating(false);
      setBlocked(true);
      showDialog({
        title: t('remindersScreen.offTitle'),
        message: t('remindersScreen.offBody'),
        tone: 'warning',
        confirm: {
          label: t('remindersScreen.openSettings'),
          onPress: () => Linking.openSettings(),
        },
        cancel: { label: t('common.cancel') },
        dismissible: true,
      });
      return;
    }
    setBlocked(false);
    try {
      await reschedule(settings);
      const on = PHONE.filter((key) => settings[key]).length;
      showNotice({
        tone: 'info',
        title: on > 0 ? t('remindersScreen.activeTitle') : t('remindersScreen.noneTitle'),
        message:
          on > 0 ? t('remindersScreen.activeBody', { count: on }) : t('remindersScreen.noneBody'),
      });
    } catch (error) {
      reportWriteError('refreshReminders')(error);
      showNotice({ tone: 'warning', title: t('remindersScreen.activateFailed') });
    } finally {
      setActivating(false);
    }
  }

  // The next check-in reminder: the 28th of this month, or of next month once that has passed.
  const thisMonth = today.slice(0, 7);
  const reminderMonth =
    Number(today.slice(8, 10)) < CHECKIN_REMINDER_DAY ? thisMonth : addMonthsToKey(thisMonth, 1);
  const dailyWaits = inQuietHours(settings.dailyHour, settings);
  const onCount = COUNTED.filter((key) => settings[key]).length;

  return (
    <Screen
      backdrop={<WashBackdrop color={colors.mintWash} />}
      floatFooter
      footer={
        <Button
          label={t('remindersScreen.activate')}
          accessibilityHint={t('remindersScreen.activateHint')}
          loading={activating}
          onPress={activate}
        />
      }
    >
      <NavHeader
        title={t('remindersScreen.title')}
        left={{ label: t('remindersScreen.profile'), onPress: () => goBack() }}
      />

      <Rise order={0}>
        <Card tone="green" style={[styles.hero, !large && styles.heroRow]}>
          <HeroGradient />
          <View style={styles.heroIcon} importantForAccessibility="no-hide-descendants">
            <Bell size={sizes.icon} color={colors.ink} strokeWidth={sizes.iconStroke} />
          </View>
          <View style={styles.flex}>
            <AppText variant="label" color="onGreenMuted">
              {t('remindersScreen.heroLabel')}
            </AppText>
            <AppText variant="h1" color="white">
              {t('remindersScreen.heroCount', { on: onCount, total: COUNTED.length })}
            </AppText>
            <AppText variant="caption" color="onGreenMuted">
              {settings.quiet
                ? t('remindersScreen.heroQuiet', { range: quietLabel(settings) })
                : t('remindersScreen.heroNoQuiet')}
            </AppText>
          </View>
        </Card>
      </Rise>

      {blocked ? (
        <Card tone="amber" style={styles.note}>
          <BellOff size={sizes.iconSmall} color={colors.amberInk} strokeWidth={sizes.iconStroke} />
          <View style={styles.flex}>
            <AppText color="amberInk" accessibilityLiveRegion="polite">
              {t('remindersScreen.blocked')}
            </AppText>
            <Button
              variant="text"
              label={t('remindersScreen.openSettings')}
              onPress={() => Linking.openSettings()}
              style={styles.openSettings}
            />
          </View>
        </Card>
      ) : null}

      <Rise order={1}>
        <Section icon={Bell} tint="green" title={t('remindersScreen.onPhone')}>
          <Card flush>
            <CheckRow
              left={<RowIcon icon={Clock} tint="green" />}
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
                    selected={
                      time.hour === settings.dailyHour && time.minute === settings.dailyMinute
                    }
                    onPress={() =>
                      save({ ...settings, dailyHour: time.hour, dailyMinute: time.minute })
                    }
                  />
                ))}
              </View>
            ) : null}
            <CheckRow
              divider
              left={<RowIcon icon={Receipt} tint="amber" />}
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
              left={<RowIcon icon={Wallet} tint="teal" />}
              title={t('remindersScreen.paydays')}
              subtitle={t('remindersScreen.paydaysSub')}
              checked={settings.paydays}
              onToggle={() => toggle('paydays')}
            />
            <CheckRow
              divider
              left={<RowIcon icon={CalendarCheck} tint="olive" />}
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
              left={<RowIcon icon={Gauge} tint="clay" />}
              title={t('remindersScreen.budget')}
              subtitle={t('remindersScreen.budgetSub')}
              checked={settings.budgetAlerts}
              onToggle={() => toggle('budgetAlerts')}
            />
            <CheckRow
              divider
              left={<RowIcon icon={Users} tint="pink" />}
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
        </Section>
      </Rise>

      <Rise order={2}>
        <Section icon={Mail} tint="blue" title={t('remindersScreen.byEmail')}>
          <Card flush>
            <CheckRow
              left={<RowIcon icon={Wallet} tint="teal" />}
              title={t('remindersScreen.paydayEmail')}
              subtitle={t('remindersScreen.paydayEmailSub')}
              checked={settings.paydayEmail}
              onToggle={() => toggle('paydayEmail')}
            />
            <CheckRow
              divider
              left={<RowIcon icon={CalendarCheck} tint="olive" />}
              title={t('remindersScreen.checkinEmail')}
              subtitle={t('remindersScreen.checkinEmailSub')}
              checked={settings.checkinEmail}
              onToggle={() => toggle('checkinEmail')}
            />
            <CheckRow
              divider
              left={<RowIcon icon={Trophy} tint="amber" />}
              title={t('remindersScreen.winsEmail')}
              subtitle={t('remindersScreen.winsEmailSub')}
              checked={settings.winsEmail}
              onToggle={() => toggle('winsEmail')}
            />
          </Card>
        </Section>
      </Rise>

      <Rise order={3}>
        <Card flush>
          <CheckRow
            left={<RowIcon icon={Moon} tint="purple" />}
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
      </Rise>

      <Rise order={4}>
        <Card tone="mint" style={styles.note}>
          <ShieldCheck
            size={sizes.iconSmall}
            color={colors.evergreen}
            strokeWidth={sizes.iconStroke}
          />
          <AppText variant="caption" color="inkMuted" style={styles.flex}>
            {t('remindersScreen.note')}
          </AppText>
        </Card>
      </Rise>
    </Screen>
  );
}

/** A group of rows with a title and a round icon. */
function Section({
  icon,
  tint,
  title,
  children,
}: {
  icon: LucideIcon;
  tint: 'green' | 'blue';
  title: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionTitle}>
        <RowIcon icon={icon} tint={tint} />
        <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
          {title}
        </AppText>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  hero: { gap: space.md },
  heroRow: { flexDirection: 'row', alignItems: 'center' },
  heroIcon: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    backgroundColor: colors.harvest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: { gap: space.md },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  chipsLabel: { paddingHorizontal: space.lg },
  openSettings: { alignSelf: 'flex-start', marginTop: space.sm },
  times: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingBottom: space.md,
  },
});
