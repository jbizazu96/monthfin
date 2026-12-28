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
  remindAllBills,
  resetAlertRecord,
  saveReminderSettings,
  useRecurring,
  useReminderSettings,
  useStreak,
} from '@/lib/firebase';
import { showDialog, showNotice } from '@/lib/dialog';
import { reminderInputs } from '@/features/paydays/logic';
import { useCheckinReminderState } from '@/features/paydays/useReminderSync';
import { loggedToday } from '@/lib/streak';
import { useToday } from '@/lib/hooks/useToday';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import { addMonthsToKey, formatDate, formatMoney, toDateKey } from '@/lib/money';
import {
  BILL_DAYS_CHOICES,
  billReminderTimes,
  dailyReminderTimes,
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
import type { DateKey, RecurringItem, ReminderSettings } from '@/types';

import { nextCheckinLabel } from '@/features/checkin/logic';
import { checkinReminderDay } from '@/lib/notifications/checkinDays';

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

const PARTNER_AMOUNTS = [5000, 10000, 25000, 50000];
const QUIET_STARTS = [21, 22, 23];
const QUIET_ENDS = [6, 7, 8, 9];

/**
 * Mockup 31: Reminders. Each household member sets their own. Checks and choices stay on the
 * page until Activate (Josue's rule): it saves them and sets them on this phone at once. Leaving
 * with changes asks "Activate your reminders?": YES does the same, NO puts everything back.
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
  const checkinState = useCheckinReminderState(session?.household.id ?? '');
  const [blocked, setBlocked] = useState(false);
  const [activating, setActivating] = useState(false);
  // The choices made on the page, not saved yet (null: nothing changed since it opened or
  // since Activate).
  const [draft, setDraft] = useState<ReminderSettings | null>(null);
  const changed =
    draft !== null && JSON.stringify(draft) !== JSON.stringify(saved ?? DEFAULT_REMINDERS);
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
  // Back, a swipe or Android's back after a change: "Activate your reminders?" YES saves and
  // activates (its answer shows on the page underneath), NO leaves them as they were.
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
  const before = saved ?? DEFAULT_REMINDERS;
  const settings = draft ?? before;

  /** A check or choice on the page: kept here until Activate (or YES when leaving). */
  function save(next: ReminderSettings) {
    setDraft(next);
  }

  /** Schedule this phone's reminders again now, with these choices. */
  function reschedule(next: ReminderSettings): Promise<void> {
    const { bills, paydays } = reminderInputs(recurring ?? []);
    return refreshReminders(next, bills, paydays, logged, checkinState);
  }

  function toggle(key: Toggle) {
    save({ ...settings, [key]: !settings[key] });
  }

  /**
   * Activate: save the page's choices, then (asking the phone if needed) set every reminder
   * that is checked on this phone, right now.
   */
  activateRef.current = activate;
  async function activate() {
    const next = settings;
    if (draft) {
      // Not awaited: works offline.
      saveReminderSettings(uid, next).catch(reportWriteError('saveReminderSettings'));
      // Heads-ups turned back on: start from where things are, without a burst of old ones.
      if (next.budgetAlerts && !before.budgetAlerts) {
        resetAlertRecord(uid).catch(reportWriteError('resetAlertRecord'));
      }
      // Bill reminders turned back on: bills saved while they were off get theirs too.
      if (next.bills && !before.bills && recurring && session) {
        remindAllBills(session.household.id, recurring).catch(reportWriteError('remindAllBills'));
      }
      setDraft(null);
    }
    const on = PHONE.filter((key) => next[key]).length;
    if (on === 0) {
      reschedule(next).catch(reportWriteError('refreshReminders'));
      showNotice({
        tone: 'info',
        title: t('remindersScreen.noneTitle'),
        message: t('remindersScreen.noneBody'),
      });
      return;
    }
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
      await reschedule(next);
      showNotice({
        tone: 'info',
        title: t('remindersScreen.activeTitle'),
        message: t('remindersScreen.activeBody', { count: on }),
      });
    } catch (error) {
      reportWriteError('refreshReminders')(error);
      showNotice({ tone: 'warning', title: t('remindersScreen.activateFailed') });
    } finally {
      setActivating(false);
    }
  }

  // The next check-in reminder: 2 days before this month ends, or next month's once it passed.
  const thisMonth = today.slice(0, 7);
  const reminderMonth =
    today <= checkinReminderDay(thisMonth) ? thisMonth : addMonthsToKey(thisMonth, 1);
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
                <NextReminder
                  kind="daily"
                  settings={settings}
                  logged={logged}
                  recurring={recurring}
                  today={today}
                />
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
                <NextReminder
                  kind="bills"
                  settings={settings}
                  logged={logged}
                  recurring={recurring}
                  today={today}
                />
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

/**
 * When the next daily or bill reminder really comes (Josue's report: a skipped day looked
 * broken): the daily one skips a day already logged, and bills come only before a due date.
 */
function NextReminder({
  kind,
  settings,
  logged,
  recurring,
  today,
}: {
  kind: 'daily' | 'bills';
  settings: ReminderSettings;
  logged: boolean;
  recurring: RecurringItem[] | undefined;
  today: DateKey;
}) {
  const t = useT();
  const now = new Date();
  const when = (date: Date) =>
    toDateKey(date) === today
      ? t('remindersScreen.atToday', { time: timeLabel(date.getHours(), date.getMinutes()) })
      : t('remindersScreen.atDay', {
          date: formatDate(date, t('dates.weekdayDay')),
          time: timeLabel(date.getHours(), date.getMinutes()),
        });
  let text: string | null;
  if (kind === 'daily') {
    const next = dailyReminderTimes(settings, now, logged)[0];
    text = next
      ? t(logged ? 'remindersScreen.nextDailyLogged' : 'remindersScreen.nextOne', {
          when: when(next),
        })
      : null;
  } else {
    const { bills } = reminderInputs(recurring ?? []);
    const next = billReminderTimes(bills, now, settings.billDaysBefore)[0];
    text = next
      ? t('remindersScreen.nextBill', { name: next.name, when: when(next.date) })
      : t('remindersScreen.noBillSoon');
  }
  if (!text) return null;
  return (
    <AppText variant="caption" color="inkMuted" style={styles.next}>
      {text}
    </AppText>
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
  next: { width: '100%' },
  times: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingBottom: space.md,
  },
});
