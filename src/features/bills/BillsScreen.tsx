import { format } from 'date-fns';
import { router } from 'expo-router';
import { Check, ReceiptText, RefreshCw } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  Card,
  EmptyState,
  Loading,
  Money,
  NavHeader,
  Screen,
  ViewMore,
} from '@/components';
import { dateBadge } from '@/features/home/logic';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { pageOf } from '@/lib/hooks/usePaged';
import { useEntriesInMonth, useRecurring } from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import { addMonthsToKey, formatMonth, monthOfDateKey, parseDateKey } from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { goBack } from '@/lib/navigation';
import { colors, radius, sizes, space } from '@/theme';
import type { RecurringItem } from '@/types';

import {
  billSubtitle,
  billTotals,
  billsForMonth,
  billsNextMonth,
  nextPaycheckLine,
  type BillLine,
} from './logic';
import { PaidSheet } from './PaidSheet';

/**
 * Mockup 24: Bills and recurring. This month's bills and repeating payments: what's paid,
 * what's due (with a Paid button) and what's coming. Tap one to change or stop it.
 */
export function BillsScreen() {
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const uid = session?.user.uid ?? '';
  const today = useToday();
  const month = monthOfDateKey(today);
  const recurring = useRecurring(hid);
  const entries = useEntriesInMonth(hid, month);
  // Each list shows 10 at a time.
  const [pagesNow, setPagesNow] = useState(1);
  const [pagesLater, setPagesLater] = useState(1);
  // The bill whose Paid was tapped: its popup asks what was really paid.
  const [paying, setPaying] = useState<RecurringItem | null>(null);

  if (!session) return null;
  const items = recurring ?? [];
  const lines = billsForMonth(items, entries ?? [], month, today);
  const totals = billTotals(lines);
  const nextMonth = addMonthsToKey(month, 1);
  const later = billsNextMonth(items, nextMonth);
  const laterTotal = billTotals(later);
  const paycheck = nextPaycheckLine(items, (d) => format(parseDateKey(d), 'MMM d'));

  return (
    <Screen>
      <PaidSheet hid={hid} uid={uid} today={today} item={paying} onClose={() => setPaying(null)} />
      <NavHeader
        title="Bills and recurring"
        left={{ label: 'Back', onPress: () => goBack('/') }}
        right={{ label: 'Add', onPress: () => router.push('/bills/new') }}
      />
      <View style={styles.tiles}>
        <Card style={styles.tile}>
          <AppText variant="caption" color="inkMuted">
            Paid this month
          </AppText>
          <Money cents={totals.paidCents} whole variant="h1" />
        </Card>
        <Card style={styles.tile}>
          <AppText variant="caption" color="inkMuted">
            Still to pay
          </AppText>
          <Money
            cents={totals.leftCents}
            whole
            variant="h1"
            color={totals.leftCents > 0 ? 'amberInk' : 'ink'}
          />
        </Card>
      </View>

      {recurring === undefined ? <Loading /> : null}
      {recurring && lines.length === 0 && later.length === 0 ? (
        <Card>
          <EmptyState
            icon={
              <ReceiptText
                size={sizes.icon}
                color={colors.evergreen}
                strokeWidth={sizes.iconStroke}
              />
            }
            title="No bills this month"
            body="Add rent, phone, insurance and other bills that repeat, and we’ll remind you."
            actionLabel="Add a bill"
            onAction={() => router.push('/bills/new')}
          />
        </Card>
      ) : (
        lines.length > 0 && (
          <Card flush>
            {pageOf(lines, pagesNow).map((line, index) => (
              <BillLineRow
                key={`${line.item.id}-${line.date}`}
                line={line}
                divider={index > 0}
                onPaid={() => setPaying(line.item)}
              />
            ))}
            <ViewMore
              hidden={lines.length - pageOf(lines, pagesNow).length}
              onPress={() => setPagesNow(pagesNow + 1)}
            />
          </Card>
        )
      )}

      {later.length > 0 ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
              Coming in {formatMonth(nextMonth, 'MMMM')}
            </AppText>
            <Money cents={laterTotal.paidCents + laterTotal.leftCents} whole />
          </View>
          <Card flush>
            {pageOf(later, pagesLater).map((line, index) => (
              <BillLineRow
                key={`${line.item.id}-${line.date}`}
                line={line}
                divider={index > 0}
                onPaid={() => undefined}
              />
            ))}
            <ViewMore
              hidden={later.length - pageOf(later, pagesLater).length}
              onPress={() => setPagesLater(pagesLater + 1)}
            />
          </Card>
        </View>
      ) : null}

      {paycheck ? (
        <Pressable
          accessibilityRole="link"
          accessibilityHint="Opens Paychecks"
          onPress={() => router.push('/paychecks')}
          style={({ pressed }) => [styles.note, pressed && styles.pressed]}
        >
          <RefreshCw
            size={sizes.iconSmall}
            color={colors.evergreen}
            strokeWidth={sizes.iconStroke}
          />
          <AppText variant="caption" color="inkMuted" style={styles.flex}>
            {paycheck}{' '}
            <AppText variant="caption" color="evergreen" style={styles.link}>
              See paychecks
            </AppText>
          </AppText>
        </Pressable>
      ) : null}
    </Screen>
  );
}

function BillLineRow({
  line,
  divider,
  onPaid,
}: {
  line: BillLine;
  divider: boolean;
  onPaid: () => void;
}) {
  const badge = dateBadge(line.date);
  const paid = line.state === 'paid';
  const late = line.state === 'late';
  const badgeStyle = paid
    ? styles.badgePaid
    : late || line.canPay
      ? styles.badgeDue
      : styles.badgeLater;
  const badgeColor = paid ? 'evergreen' : late || line.canPay ? 'amberInk' : 'inkMuted';
  // With large text the status goes under the name instead of squeezing it.
  const large = useLargeText();
  const status = paid ? (
    <View style={styles.status}>
      <Check size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
      <AppText variant="label" color="evergreen">
        Paid
      </AppText>
    </View>
  ) : line.canPay ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Mark ${line.item.name} paid`}
      onPress={onPaid}
      hitSlop={6}
      style={({ pressed }) => [styles.paidButton, pressed && styles.pressed]}
    >
      <AppText variant="label" color="evergreen">
        Paid
      </AppText>
    </Pressable>
  ) : (
    <AppText variant="caption" color={late ? 'amberInk' : 'inkMuted'}>
      {late ? 'Late' : 'Upcoming'}
    </AppText>
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Change or stop this bill"
      onPress={() => router.push({ pathname: '/bills/[id]', params: { id: line.item.id } })}
      style={({ pressed }) => [styles.row, divider && styles.divider, pressed && styles.pressed]}
    >
      <View style={[styles.badge, badgeStyle]} importantForAccessibility="no-hide-descendants">
        <AppText variant="small" color={badgeColor} maxFontSizeMultiplier={1.3}>
          {badge.month}
        </AppText>
        <AppText variant="bodyStrong" color={badgeColor} maxFontSizeMultiplier={1.3}>
          {badge.day.padStart(2, '0')}
        </AppText>
      </View>
      <View style={styles.flex}>
        <AppText variant="bodyStrong" numberOfLines={large ? undefined : 1}>
          {line.item.name}
        </AppText>
        <AppText variant="caption" color="inkMuted" numberOfLines={large ? undefined : 1}>
          {billSubtitle(line.item, line.amountCents)}
        </AppText>
        {large ? status : null}
      </View>
      {large ? null : status}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', gap: space.md },
  tile: { flex: 1, gap: space.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 64,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
  pressed: { backgroundColor: colors.mintWash },
  badge: {
    minWidth: 48,
    minHeight: 48,
    padding: space.xs,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgePaid: { backgroundColor: colors.mintWash },
  badgeDue: { backgroundColor: colors.amberWash },
  badgeLater: { backgroundColor: colors.track },
  flex: { flex: 1 },
  status: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  paidButton: {
    minHeight: 36,
    paddingHorizontal: space.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.evergreen,
    justifyContent: 'center',
  },
  section: { gap: space.sm },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: sizes.touchTarget },
  link: { textDecorationLine: 'underline' },
});
