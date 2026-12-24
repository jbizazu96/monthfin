import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import {
  Bell,
  CalendarCheck,
  Code,
  Crown,
  Download,
  FileText,
  Flame,
  HeartHandshake,
  Landmark,
  Languages,
  LayoutGrid,
  ListChecks,
  Mail,
  MessageSquare,
  Repeat,
  Shield,
  Sparkles,
  Star,
  Target,
  Trophy,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, ListRow, Screen } from '@/components';
import {
  deleteAccount,
  fetchAllEntries,
  FunctionError,
  signOutUser,
  useAccounts,
  useAllCategories,
  useCategories,
  useGoals,
  useRecurring,
  useReminderSettings,
} from '@/lib/firebase';
import { confirmDanger, showDialog, showNotice } from '@/lib/dialog';
import { openManageSubscriptions } from '@/lib/purchases';
import { useToday } from '@/lib/hooks/useToday';
import { appVersionLabel, contactSupport, openPage, privacyUrl, termsUrl } from '@/lib/links';
import { rateMonthFin } from '@/lib/review';
import { DEFAULT_REMINDERS } from '@/lib/notifications';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { useHousehold } from '@/lib/session';
import { categoryColors, colors, fonts, radius, sizes, space } from '@/theme';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';

import { shareEntriesCsv } from '@/features/settings/exportCsv';
import { soonestPayday } from '@/features/paydays/logic';
import { LanguageRow } from '@/features/account/LanguageRow';
import { remindersSummary } from '@/features/settings/logic';
import { ProSheet, useProAccess } from '@/features/pro';
import { deleteWarning, type ProSheetReason } from '@/features/pro/logic';
import { useWins } from '@/features/wins/useWins';
import { WinTile } from '@/features/wins/WinTile';
import { t, useT } from '@/lib/i18n';
import { shortDate } from '@/features/debts/logic';

function byId<T extends { id: string; name: string }>(list: T[] | undefined) {
  return Object.fromEntries((list ?? []).map((item) => [item.id, { name: item.name }]));
}

/** A titled group of Profile rows (Josue's choice: every group has a title; Wins stays on top). */
function Group({ title, order, children }: { title: string; order: number; children: ReactNode }) {
  return (
    <Rise order={order}>
      <View style={styles.group}>
        <AppText variant="h2" accessibilityRole="header">
          {title}
        </AppText>
        <Card flush>{children}</Card>
      </View>
    </Rise>
  );
}

type Tint = keyof typeof categoryColors;

/** The small round colored icon at the start of a Profile row (decorative). */
function RowIcon({ icon: Icon, tint }: { icon: LucideIcon; tint: Tint }) {
  const color = categoryColors[tint];
  return (
    <View
      style={[styles.rowIcon, { backgroundColor: color.bg }]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Icon size={sizes.iconSmall} color={color.fg} strokeWidth={sizes.iconStroke} />
    </View>
  );
}

/** One number on the green card: the streak, the best streak, the wins. */
function HeroStat({
  icon: Icon,
  label,
  value,
  large,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  large: boolean;
}) {
  return (
    <View
      style={large ? styles.statStacked : styles.stat}
      accessible
      accessibilityLabel={`${label}: ${value}`}
    >
      <View style={styles.statTop}>
        <Icon size={14} color={colors.harvest} strokeWidth={sizes.iconStroke} />
        <AppText variant="small" color="onGreenMuted">
          {label}
        </AppText>
      </View>
      <AppText variant="bodyStrong" color="white" style={styles.statValue}>
        {value}
      </AppText>
    </View>
  );
}

/** "Free", "Pro Single", "Pro Couple". */
function planLabel(plan: 'free' | 'single' | 'couple'): string {
  return t(
    plan === 'free'
      ? 'profile.free'
      : plan === 'single'
        ? 'profile.proSingle'
        : 'profile.proCouple',
  );
}

/** The harvest "Upgrade" tag on a Profile row. */
function UpgradePill() {
  return (
    <View style={styles.pill}>
      <AppText variant="label">{t('profile.upgrade')}</AppText>
    </View>
  );
}

/** Mockup 14: Profile, the way into settings. Wins (badges) come with Milestone 13. */
export function ProfileScreen() {
  useT();
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const uid = session?.user.uid ?? '';
  const categories = useCategories(hid);
  const allCategories = useAllCategories(hid);
  const accounts = useAccounts(hid);
  const goals = useGoals(hid);
  const recurring = useRecurring(hid);
  const reminders = useReminderSettings(uid) ?? DEFAULT_REMINDERS;
  const today = useToday();
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const access = useProAccess();
  const [proSheet, setProSheet] = useState<ProSheetReason | null>(null);
  const wins = useWins(hid, uid);
  const large = useLargeText();

  if (!session) return null;
  const { profile, household } = session;
  const nextPay = soonestPayday(recurring ?? [], today);
  const memberNames = household.memberIds.map(
    (id) => household.members[id]?.name ?? t('profile.member'),
  );
  const count = household.memberIds.length;
  const alone = count <= 1;
  // The 4 newest badges; until there are 4, the next ones to win, greyed out.
  const shownWins = [
    ...(wins?.earned ?? []).map((win) => ({ win, locked: false })),
    ...(wins?.locked ?? []).map((win) => ({ win, locked: true })),
  ].slice(0, 4);

  async function exportData() {
    setExporting(true);
    try {
      const entries = await fetchAllEntries(hid);
      await shareEntriesCsv(
        entries,
        {
          categories: byId(allCategories),
          accounts: byId(accounts),
          members: household.members,
        },
        today,
      );
    } catch {
      showNotice({
        tone: 'warning',
        title: t('profile.exportFailed'),
        message: t('activity.reportTryAgain'),
      });
    } finally {
      setExporting(false);
    }
  }

  async function rate() {
    if (!(await rateMonthFin())) {
      showNotice({
        title: t('profile.rateThanks'),
        message: t('profile.rateLater'),
      });
    }
  }

  function confirmDelete() {
    // Deleting the account doesn't stop the store from charging (Apple expects us to say so).
    if (deleteWarning(access)) {
      showDialog({
        tone: 'warning',
        title: t('profile.cancelFirst'),
        message: t('profile.cancelFirstBody'),
        confirm: { label: t('profile.manage'), onPress: openManageSubscriptions },
        cancel: { label: t('profile.deleteAnyway'), onPress: askDelete },
      });
      return;
    }
    askDelete();
  }

  function askDelete() {
    confirmDanger({
      title: t('profile.deleteTitle'),
      message: alone
        ? t('profile.deleteAlone')
        : t('profile.deleteShared', { household: household.name }),
      onConfirm: () => void runDelete(),
    });
  }

  async function runDelete() {
    setDeleting(true);
    try {
      await deleteAccount();
      await Notifications.cancelAllScheduledNotificationsAsync().catch(() => undefined);
      await signOutUser();
    } catch (e) {
      setDeleting(false);
      showNotice({
        tone: 'warning',
        title: t('profile.notDeleted'),
        message: e instanceof FunctionError ? e.message : t('activity.reportTryAgain'),
      });
    }
  }

  return (
    <Screen
      startOnTop
      underTabBar
      edges={['top']}
      backdrop={<WashBackdrop color={colors.mintWash} />}
    >
      <Rise order={0}>
        <Card tone="green" style={styles.hero}>
          <HeroGradient />
          <View style={styles.header}>
            <View
              style={styles.avatar}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <AppText color="ink" style={styles.initial}>
                {(profile.name[0] ?? '?').toUpperCase()}
              </AppText>
            </View>
            <View style={styles.flex}>
              <AppText variant="h1" color="white" style={styles.name} accessibilityRole="header">
                {profile.name}
              </AppText>
              <AppText variant="caption" color="onGreenMuted">
                {household.name} · {t('profile.members', { count })}
              </AppText>
            </View>
          </View>
          {access ? (
            <View style={styles.planChip}>
              <Crown size={14} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
              <AppText variant="label" color="evergreen">
                {access.status === 'free' ? t('profile.free') : planLabel(access.plan)}
              </AppText>
            </View>
          ) : null}
          {wins ? (
            <View style={large ? styles.statsStacked : styles.stats}>
              <HeroStat
                icon={Flame}
                label={t('profile.statStreak')}
                value={t('profile.days', { count: wins.liveDays })}
                large={large}
              />
              <HeroStat
                icon={Sparkles}
                label={t('profile.statBest')}
                value={t('profile.days', { count: wins.streak.best })}
                large={large}
              />
              <HeroStat
                icon={Trophy}
                label={t('profile.statWins')}
                value={String(wins.earned.length)}
                large={large}
              />
            </View>
          ) : null}
        </Card>
      </Rise>

      <Rise order={1}>
        <View style={styles.section}>
          <View style={styles.winsHeader}>
            <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
              {t('profile.wins')}
            </AppText>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={t('profile.seeAllWins')}
              onPress={() => router.push('/wins')}
              hitSlop={10}
            >
              <AppText variant="label" color="evergreen">
                {t('home.seeAll')}
              </AppText>
            </Pressable>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('profile.yourWins')}
            accessibilityHint={t('profile.winsHint')}
            onPress={() => router.push('/wins')}
          >
            <Card style={styles.winsRow}>
              {shownWins.map(({ win, locked }) => (
                <WinTile key={win.id} win={win} locked={locked} />
              ))}
            </Card>
          </Pressable>
        </View>
      </Rise>
      <Group title={t('profile.household')} order={2}>
        <ListRow
          left={<RowIcon icon={Users} tint="pink" />}
          title={t('profile.householdMembers')}
          value={memberNames.join(', ')}
          showChevron
          accessibilityLabel={t('profile.membersLabel', { names: memberNames.join(', ') })}
          onPress={() => router.push('/settings/invite')}
        />
        {access?.plan === 'single' && access.via === 'own' ? (
          <ListRow
            divider
            left={<RowIcon icon={HeartHandshake} tint="amber" />}
            title={t('profile.upgradeCouple')}
            subtitle={t('profile.upgradeCoupleSub')}
            right={<UpgradePill />}
            accessibilityLabel={t('profile.upgradeCoupleLabel')}
            onPress={() => setProSheet({ kind: 'couple' })}
          />
        ) : null}
      </Group>

      <Group title={t('profile.budget')} order={3}>
        <ListRow
          left={<RowIcon icon={LayoutGrid} tint="green" />}
          title={t('profile.categories')}
          value={categories ? String(categories.length) : ''}
          showChevron
          onPress={() => router.push('/settings/categories')}
        />
        <ListRow
          divider
          left={<RowIcon icon={Wallet} tint="teal" />}
          title={t('profile.paychecks')}
          value={nextPay ? t('profile.nextPay', { date: shortDate(nextPay) }) : ''}
          showChevron
          accessibilityLabel={
            nextPay
              ? t('profile.nextPayLabel', { date: shortDate(nextPay) })
              : t('profile.paychecks')
          }
          onPress={() => router.push('/paychecks')}
        />
        <ListRow
          divider
          left={<RowIcon icon={Repeat} tint="blue" />}
          title={t('profile.recurring')}
          value={recurring ? String(recurring.length) : ''}
          showChevron
          onPress={() => router.push('/bills')}
        />
        <ListRow
          divider
          left={<RowIcon icon={ListChecks} tint="purple" />}
          title={t('profile.allEntries')}
          showChevron
          onPress={() => router.push('/entries')}
        />
        <ListRow
          divider
          left={<RowIcon icon={CalendarCheck} tint="olive" />}
          title={t('profile.checkin')}
          showChevron
          onPress={() => router.push('/checkin/recap')}
        />
      </Group>

      <Group title={t('profile.debtsGoals')} order={4}>
        <ListRow
          left={<RowIcon icon={Landmark} tint="blue" />}
          title={t('profile.debtsSavings')}
          value={accounts ? String(accounts.length) : ''}
          showChevron
          onPress={() => router.push('/accounts')}
        />
        <ListRow
          divider
          left={<RowIcon icon={Target} tint="clay" />}
          title={t('profile.goals')}
          value={goals ? String(goals.length) : ''}
          showChevron
          onPress={() => router.push('/goals')}
        />
      </Group>

      <Group title={t('profile.account')} order={5}>
        <ListRow
          left={<RowIcon icon={Crown} tint="amber" />}
          title={t('profile.yourPlan')}
          value={access?.status === 'free' ? undefined : access ? planLabel(access.plan) : ''}
          right={access?.status === 'free' ? <UpgradePill /> : undefined}
          showChevron={access?.status !== 'free'}
          accessibilityLabel={
            access?.status === 'free'
              ? t('profile.planFreeLabel')
              : t('profile.planLabel', { plan: access ? planLabel(access.plan) : '' })
          }
          onPress={() =>
            access?.status === 'free' ? setProSheet({ kind: 'upgrade' }) : router.push('/plan')
          }
        />
        <ListRow
          divider
          left={<RowIcon icon={UserRound} tint="green" />}
          title={t('profile.yourAccount')}
          value={profile.name}
          showChevron
          accessibilityLabel={t('profile.yourAccountLabel')}
          onPress={() => router.push('/settings/account')}
        />
        <LanguageRow divider left={<RowIcon icon={Languages} tint="teal" />} />
        <ListRow
          divider
          left={<RowIcon icon={Bell} tint="clay" />}
          title={t('profile.reminders')}
          value={remindersSummary(reminders)}
          showChevron
          onPress={() => router.push('/settings/reminders')}
        />
        <ListRow
          divider
          left={<RowIcon icon={Download} tint="purple" />}
          title={t('profile.exportData')}
          value={exporting ? t('profile.preparing') : 'CSV'}
          showChevron
          accessibilityLabel={t('profile.exportLabel')}
          onPress={exporting ? undefined : exportData}
        />
      </Group>

      <Group title={t('profile.help')} order={6}>
        <ListRow
          left={<RowIcon icon={MessageSquare} tint="green" />}
          title={t('profile.feedback')}
          showChevron
          onPress={() => router.push('/feedback')}
        />
        <ListRow
          divider
          left={<RowIcon icon={Mail} tint="blue" />}
          title={t('profile.contact')}
          value={t('profile.email')}
          showChevron
          onPress={contactSupport}
        />
        <ListRow
          divider
          left={<RowIcon icon={Star} tint="amber" />}
          title={t('profile.rate')}
          showChevron
          onPress={rate}
        />
        <ListRow
          divider
          left={<RowIcon icon={Shield} tint="teal" />}
          title={t('profile.privacy')}
          showChevron
          onPress={() => openPage(privacyUrl())}
        />
        <ListRow
          divider
          left={<RowIcon icon={FileText} tint="olive" />}
          title={t('profile.terms')}
          showChevron
          onPress={() => openPage(termsUrl())}
        />
      </Group>

      {__DEV__ ? (
        <Group title={t('profile.developer')} order={7}>
          <ListRow
            left={<RowIcon icon={Code} tint="purple" />}
            title={t('profile.gallery')}
            subtitle={t('profile.developerOnly')}
            showChevron
            onPress={() => router.push('/dev/components')}
          />
        </Group>
      ) : null}

      <ProSheet
        visible={proSheet !== null}
        reason={proSheet ?? { kind: 'upgrade' }}
        onClose={() => setProSheet(null)}
      />

      <AppText variant="caption" color="inkMuted">
        {t('profile.signedInAs', { email: profile.email })}
      </AppText>
      <Button variant="secondary" label={t('common.logOut')} onPress={() => signOutUser()} />
      <Button
        variant="dangerText"
        label={deleting ? t('profile.deleting') : t('profile.deleteAccount')}
        disabled={deleting}
        onPress={confirmDelete}
      />
      <Card tone="mint" style={styles.privacy}>
        <Shield size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
        <AppText variant="caption" style={styles.flex}>
          {t('profile.privacyNote')}
        </AppText>
      </Card>
      <AppText variant="caption" color="inkMuted" align="center">
        {appVersionLabel()}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pill: {
    backgroundColor: colors.harvest,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  hero: { gap: space.md },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.harvest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.mintWash,
  },
  stats: {
    flexDirection: 'row',
    gap: space.sm,
    paddingTop: space.md,
    borderTopWidth: 1,
    borderTopColor: colors.evergreen700,
  },
  statsStacked: {
    gap: space.sm,
    paddingTop: space.md,
    borderTopWidth: 1,
    borderTopColor: colors.evergreen700,
  },
  stat: { flex: 1, gap: 2 },
  statStacked: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  statTop: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  statValue: { fontFamily: fonts.displaySemiBold, fontSize: 18 },
  section: { gap: space.sm },
  privacy: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  rowIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: { fontFamily: fonts.displaySemiBold, fontSize: 22 },
  flex: { flex: 1 },
  group: { gap: space.sm },
  winsHeader: { flexDirection: 'row', alignItems: 'center' },
  winsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
    rowGap: space.md,
  },
  name: { fontSize: 24 },
});
