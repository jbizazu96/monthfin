import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, CategoryIcon, Card, EmptyState, Money, ProgressBar, Screen } from '@/components';
import {
  markBillPaid,
  reportWriteError,
  useAccounts,
  useBalanceEntries,
  useCategories,
  useEntriesOn,
  useMonth,
  useRecurring,
} from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import {
  emptySummary,
  formatMonth,
  isDebtAccount,
  monthOfDateKey,
  moneyLeft,
  spending,
  totalDebt,
} from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import type { Account, Category, Entry, RecurringItem } from '@/types';

import { billsDueSoon, dateBadge, dueLabel, entryLabels, signedAmount, spentShare } from './logic';

export function greeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

/** How many bills Home lists before "the rest are in Bills". */
const MAX_BILLS = 3;

/**
 * Mockup 11: Home. Reads the month summary doc (not every entry) for the green card,
 * so it stays fast as entries grow. Everything updates live, offline included.
 */
export function HomeScreen() {
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const today = useToday();
  const month = monthOfDateKey(today);
  const summary = useMonth(hid, month);
  const todays = useEntriesOn(hid, today);
  const recurring = useRecurring(hid);
  const categories = useCategories(hid);
  const accounts = useAccounts(hid);
  const balanceEntries = useBalanceEntries(hid);

  if (!session) return null;
  const uid = session.user.uid;
  const totals = summary ?? emptySummary();
  const left = moneyLeft(totals);
  const spent = spending(totals);
  const hasDebts = (accounts ?? []).some(isDebtAccount);
  const debtLeft = totalDebt(accounts ?? [], balanceEntries ?? []);
  const bills = billsDueSoon(recurring ?? [], today).slice(0, MAX_BILLS);
  const names = {
    categories: Object.fromEntries((categories ?? []).map((c) => [c.id, c])),
    accounts: Object.fromEntries((accounts ?? []).map((a) => [a.id, a])),
    members: session.household.members,
  };
  const nothingYet = totals.entryCount === 0 && (todays ?? []).length === 0;

  function markPaid(item: RecurringItem) {
    // Not awaited: the bill disappears from the list as soon as the phone saves it.
    markBillPaid(hid, item, { date: today, memberId: uid }).catch(reportWriteError('markBillPaid'));
  }

  return (
    <Screen edges={['top']} contentStyle={styles.content}>
      <View>
        <AppText variant="caption" color="inkMuted">
          {greeting(new Date().getHours())}, {session.profile.name}
        </AppText>
        <AppText variant="h2" accessibilityRole="header">
          {formatMonth(month, 'MMMM')}
        </AppText>
      </View>

      <Card tone="green" style={styles.hero}>
        <AppText variant="caption" color="onGreenMuted">
          Money left this month
        </AppText>
        <Money cents={left} variant="display" color={left >= 0 ? 'white' : 'overRed'} />
        <ProgressBar
          value={spentShare(totals.incomeCents, spent + totals.savedCents)}
          tone="harvest"
          onGreen
          accessibilityLabel="How much of this month’s income is used"
        />
        <View style={styles.stats}>
          <Stat label="Spent" cents={spent} />
          <Stat label="Saved" cents={totals.savedCents} />
          {hasDebts ? (
            <Stat label="Debt left" cents={debtLeft} />
          ) : (
            <Stat label="Debt paid" cents={totals.debtPaidCents} />
          )}
        </View>
      </Card>

      {bills.length > 0 ? (
        <View style={styles.section}>
          <AppText variant="h2" accessibilityRole="header">
            Bills coming up
          </AppText>
          {bills.map((bill) => (
            <BillRow key={bill.id} bill={bill} today={today} onPaid={() => markPaid(bill)} />
          ))}
        </View>
      ) : null}

      {nothingYet ? (
        <Card>
          <EmptyState
            icon={
              <Plus size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
            }
            title="Your month starts here"
            body="Tap + to log your first expense. It takes 5 seconds."
            actionLabel="Log an expense"
            onAction={() => router.push('/add')}
          />
        </Card>
      ) : (
        <View style={styles.section}>
          <AppText variant="h2" accessibilityRole="header">
            Today
          </AppText>
          {(todays ?? []).length === 0 ? (
            <Card>
              <AppText color="inkMuted">Nothing logged today yet. Tap + to add.</AppText>
            </Card>
          ) : (
            <Card flush>
              {(todays ?? []).map((entry, index) => (
                <EntryRow key={entry.id} entry={entry} names={names} divider={index > 0} />
              ))}
            </Card>
          )}
        </View>
      )}
    </Screen>
  );
}

function Stat({ label, cents }: { label: string; cents: number }) {
  return (
    <View style={styles.stat}>
      <AppText variant="small" color="onGreenMuted">
        {label}
      </AppText>
      <Money cents={cents} whole color="white" variant="bodyStrong" />
    </View>
  );
}

function BillRow({
  bill,
  today,
  onPaid,
}: {
  bill: RecurringItem;
  today: string;
  onPaid: () => void;
}) {
  const badge = dateBadge(bill.nextDate);
  const late = bill.nextDate < today;
  const kind = bill.template.type === 'debt_payment' ? 'Debt payment' : null;
  return (
    <Card style={styles.billRow}>
      <View style={[styles.badge, late && styles.badgeLate]} importantForAccessibility="no">
        <AppText variant="small" color={late ? 'amberInk' : 'evergreen'}>
          {badge.month}
        </AppText>
        <AppText variant="bodyStrong" color={late ? 'amberInk' : 'evergreen'}>
          {badge.day}
        </AppText>
      </View>
      <View style={styles.flex}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {bill.name}
        </AppText>
        <AppText variant="caption" color={late ? 'amberInk' : 'inkMuted'}>
          {kind && !late ? kind : dueLabel(bill.nextDate, today)}
        </AppText>
      </View>
      <Money cents={bill.template.amountCents} variant="bodyStrong" />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Mark ${bill.name} paid`}
        onPress={onPaid}
        hitSlop={6}
        style={({ pressed }) => [styles.paid, pressed && styles.paidPressed]}
      >
        <AppText variant="label" color="evergreen">
          Paid
        </AppText>
      </Pressable>
    </Card>
  );
}

function EntryRow({
  entry,
  names,
  divider,
}: {
  entry: Entry;
  names: {
    categories: Record<string, Category>;
    accounts: Record<string, Account>;
    members: Record<string, { name: string }>;
  };
  divider: boolean;
}) {
  const { title, subtitle } = entryLabels(entry, names);
  const category = entry.categoryId ? names.categories[entry.categoryId] : undefined;
  const account = entry.accountId ? names.accounts[entry.accountId] : undefined;
  const amount = signedAmount(entry);
  return (
    <View style={[styles.entry, divider && styles.divider]} accessible>
      <CategoryIcon
        moneyIn={amount >= 0}
        type={entry.type}
        icon={category?.icon}
        name={category?.name ?? account?.name}
        accountType={account?.type}
      />
      <View style={styles.flex}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {title}
        </AppText>
        <AppText variant="caption" color="inkMuted" numberOfLines={1}>
          {subtitle}
        </AppText>
      </View>
      <Money cents={amount} signed variant="bodyStrong" color={amount >= 0 ? 'evergreen' : 'ink'} />
    </View>
  );
}

const styles = StyleSheet.create({
  // Room at the bottom so the + button never covers the last row.
  content: { paddingBottom: sizes.fab + space.xxl },
  hero: { gap: space.sm },
  stats: { flexDirection: 'row', marginTop: space.xs },
  stat: { flex: 1, gap: 2 },
  section: { gap: space.sm },
  flex: { flex: 1, gap: 2 },
  billRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  badge: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    backgroundColor: colors.mintWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeLate: { backgroundColor: colors.amberWash },
  paid: {
    minHeight: sizes.touchTarget - 8,
    minWidth: 56,
    paddingHorizontal: space.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.evergreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paidPressed: { backgroundColor: colors.mintWash },
  entry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
});
