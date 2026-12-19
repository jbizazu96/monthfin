import { format } from 'date-fns';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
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
import { appVersionLabel, contactSupport, openPage, PRIVACY_URL, TERMS_URL } from '@/lib/links';
import { rateMonthFin } from '@/lib/review';
import { parseDateKey } from '@/lib/money';
import { DEFAULT_REMINDERS } from '@/lib/notifications';
import { useHousehold } from '@/lib/session';
import { colors, fonts, radius, space } from '@/theme';

import { shareEntriesCsv } from '@/features/settings/exportCsv';
import { soonestPayday } from '@/features/paydays/logic';
import { remindersSummary } from '@/features/settings/logic';
import { ProSheet, useProAccess } from '@/features/pro';
import { deleteWarning, type ProSheetReason } from '@/features/pro/logic';
import { useWins } from '@/features/wins/useWins';
import { WinTile } from '@/features/wins/WinTile';

function byId<T extends { id: string; name: string }>(list: T[] | undefined) {
  return Object.fromEntries((list ?? []).map((item) => [item.id, { name: item.name }]));
}

/** A titled group of Profile rows (Josue's choice: every group has a title; Wins stays on top). */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <AppText variant="h2" accessibilityRole="header">
        {title}
      </AppText>
      <Card flush>{children}</Card>
    </View>
  );
}

/** "Free", "Pro Single", "Pro Couple". */
function planLabel(plan: 'free' | 'single' | 'couple'): string {
  return plan === 'free' ? 'Free' : `Pro ${plan === 'single' ? 'Single' : 'Couple'}`;
}

/** The harvest "Upgrade" tag on a Profile row. */
function UpgradePill() {
  return (
    <View style={styles.pill}>
      <AppText variant="label">Upgrade</AppText>
    </View>
  );
}

/** Mockup 14: Profile, the way into settings. Wins (badges) come with Milestone 13. */
export function ProfileScreen() {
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

  if (!session) return null;
  const { profile, household } = session;
  const nextPay = soonestPayday(recurring ?? [], today);
  const memberNames = household.memberIds.map((id) => household.members[id]?.name ?? 'Member');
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
        title: 'Export didn’t work',
        message: 'Please try again in a moment.',
      });
    } finally {
      setExporting(false);
    }
  }

  async function rate() {
    if (!(await rateMonthFin())) {
      showNotice({
        title: 'Thanks for wanting to rate us!',
        message: 'Rating opens once MonthFin is in the App Store and Google Play.',
      });
    }
  }

  function confirmDelete() {
    // Deleting the account doesn't stop the store from charging (Apple expects us to say so).
    if (deleteWarning(access)) {
      showDialog({
        tone: 'warning',
        title: 'Cancel your subscription first',
        message:
          'Deleting your account doesn’t stop MonthFin Pro billing. Cancel it in the App Store or Google Play, then delete your account.',
        confirm: { label: 'Manage subscription', onPress: openManageSubscriptions },
        cancel: { label: 'Delete anyway', onPress: askDelete },
      });
      return;
    }
    askDelete();
  }

  function askDelete() {
    confirmDanger({
      title: 'Delete your account?',
      message: alone
        ? 'This deletes your account and everything in this household: entries, budgets, debts, goals and bills. It can’t be undone.'
        : `This deletes your account and removes you from ${household.name}. Your entries stay, so the budget still adds up for the others. It can’t be undone.`,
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
        title: 'Your account wasn’t deleted',
        message: e instanceof FunctionError ? e.message : 'Please try again in a moment.',
      });
    }
  }

  return (
    <Screen startOnTop edges={['top']}>
      <View style={styles.header}>
        <View
          style={styles.avatar}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <AppText color="white" style={styles.initial}>
            {(profile.name[0] ?? '?').toUpperCase()}
          </AppText>
        </View>
        <View style={styles.flex}>
          <AppText variant="h1" style={styles.name} accessibilityRole="header">
            {profile.name}
          </AppText>
          <AppText variant="caption" color="inkMuted">
            {household.name} · {count} {count === 1 ? 'member' : 'members'} · USD
          </AppText>
        </View>
      </View>

      <View style={styles.winsHeader}>
        <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
          Wins
        </AppText>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="See all wins"
          onPress={() => router.push('/wins')}
          hitSlop={10}
        >
          <AppText variant="label" color="evergreen">
            See all
          </AppText>
        </Pressable>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Your wins"
        accessibilityHint="Opens all your streaks and badges"
        onPress={() => router.push('/wins')}
      >
        <Card style={styles.winsRow}>
          {shownWins.map(({ win, locked }) => (
            <WinTile key={win.id} win={win} locked={locked} />
          ))}
        </Card>
      </Pressable>
      <Group title="Household">
        <ListRow
          title="Household members"
          value={memberNames.join(', ')}
          showChevron
          accessibilityLabel={`Household members: ${memberNames.join(', ')}. Invite your partner`}
          onPress={() => router.push('/settings/invite')}
        />
        {access?.plan === 'single' && access.via === 'own' ? (
          <ListRow
            divider
            title="Upgrade to Couple"
            subtitle="Share your budget with your partner"
            right={<UpgradePill />}
            accessibilityLabel="Upgrade to Couple: share your budget with your partner"
            onPress={() => setProSheet({ kind: 'couple' })}
          />
        ) : null}
      </Group>

      <Group title="Budget">
        <ListRow
          title="Categories and budgets"
          value={categories ? String(categories.length) : ''}
          showChevron
          onPress={() => router.push('/settings/categories')}
        />
        <ListRow
          divider
          title="Paychecks"
          value={nextPay ? `Next ${format(parseDateKey(nextPay), 'MMM d')}` : ''}
          showChevron
          accessibilityLabel={
            nextPay
              ? `Paychecks. Next payday ${format(parseDateKey(nextPay), 'MMMM d')}`
              : 'Paychecks'
          }
          onPress={() => router.push('/paychecks')}
        />
        <ListRow
          divider
          title="Recurring bills and income"
          value={recurring ? String(recurring.length) : ''}
          showChevron
          onPress={() => router.push('/bills')}
        />
        <ListRow divider title="All entries" showChevron onPress={() => router.push('/entries')} />
        <ListRow
          divider
          title="Monthly check-in"
          showChevron
          onPress={() => router.push('/checkin/recap')}
        />
      </Group>

      <Group title="Debts and goals">
        <ListRow
          title="Debts and savings"
          value={accounts ? String(accounts.length) : ''}
          showChevron
          onPress={() => router.push('/accounts')}
        />
        <ListRow
          divider
          title="Goals"
          value={goals ? String(goals.length) : ''}
          showChevron
          onPress={() => router.push('/goals')}
        />
      </Group>

      <Group title="Account">
        <ListRow
          title="Your plan"
          value={access?.status === 'free' ? undefined : access ? planLabel(access.plan) : ''}
          right={access?.status === 'free' ? <UpgradePill /> : undefined}
          showChevron={access?.status !== 'free'}
          accessibilityLabel={
            access?.status === 'free'
              ? 'Your plan: Free. Upgrade to MonthFin Pro'
              : `Your plan: ${access ? planLabel(access.plan) : ''}`
          }
          onPress={() =>
            access?.status === 'free' ? setProSheet({ kind: 'upgrade' }) : router.push('/plan')
          }
        />
        <ListRow
          divider
          title="Your account"
          value={profile.name}
          showChevron
          accessibilityLabel="Your account: name, email and password"
          onPress={() => router.push('/settings/account')}
        />
        <ListRow
          divider
          title="Reminders"
          value={remindersSummary(reminders)}
          showChevron
          onPress={() => router.push('/settings/reminders')}
        />
        <ListRow
          divider
          title="Export data"
          value={exporting ? 'Preparing…' : 'CSV'}
          showChevron
          accessibilityLabel="Export data as a CSV file"
          onPress={exporting ? undefined : exportData}
        />
      </Group>

      <Group title="Help">
        <ListRow title="Contact us" value="Email" showChevron onPress={contactSupport} />
        <ListRow divider title="Rate MonthFin" showChevron onPress={rate} />
        <ListRow divider title="Privacy Policy" showChevron onPress={() => openPage(PRIVACY_URL)} />
        <ListRow divider title="Terms of Use" showChevron onPress={() => openPage(TERMS_URL)} />
      </Group>

      {__DEV__ ? (
        <Group title="Developer">
          <ListRow
            title="Component gallery"
            subtitle="Developer only"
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
        Signed in as {profile.email}
      </AppText>
      <Button variant="secondary" label="Log out" onPress={() => signOutUser()} />
      <Button
        variant="text"
        label={deleting ? 'Deleting…' : 'Delete account'}
        disabled={deleting}
        onPress={confirmDelete}
      />
      <AppText variant="caption" color="inkMuted">
        No bank connection. Your data is only what you type, and it is never sold. Coach sends your
        household’s totals (and notes, if you turn that on) and your question to Anthropic only
        after you agree in Meet Coach.
      </AppText>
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
  avatar: {
    width: 52,
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.evergreen,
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
