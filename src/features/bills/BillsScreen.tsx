import { router, useFocusEffect } from 'expo-router';
import {
  CalendarClock,
  Check,
  ChevronDown,
  CircleCheck,
  type LucideIcon,
  ReceiptText,
  RefreshCw,
} from 'lucide-react-native';
import { type ReactNode, useCallback, useState } from 'react';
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
import { deleteEntry, reportWriteError, useEntriesInMonth, useRecurring } from '@/lib/firebase';
import { confirmDanger, showDialog } from '@/lib/dialog';
import { useToday } from '@/lib/hooks/useToday';
import {
  addMonthsToKey,
  formatDate,
  formatMoney,
  monthInText,
  monthOfDateKey,
  parseDateKey,
} from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { goBack } from '@/lib/navigation';
import { categoryColors, colors, radius, sizes, space } from '@/theme';
import { CountUpMoney } from '@/features/home/CountUpMoney';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import type { Entry, RecurringItem } from '@/types';

import {
  billSubtitle,
  billTotals,
  billsForMonth,
  billsNextMonth,
  nextPaycheckLine,
  type BillLine,
} from './logic';
import { ChangePaidSheet, PaidSheet } from './PaidSheet';
import { t, useT } from '@/lib/i18n';

type Tint = keyof typeof categoryColors;

/** A section title with a small round colored icon, and an optional amount on the right. */
function SectionTitle({
  icon: Icon,
  tint,
  title,
  right,
}: {
  icon: LucideIcon;
  tint: Tint;
  title: string;
  right?: ReactNode;
}) {
  const color = categoryColors[tint];
  return (
    <View style={styles.sectionHeader}>
      <View
        style={[styles.roundIcon, { backgroundColor: color.bg }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Icon size={sizes.iconSmall} color={color.fg} strokeWidth={sizes.iconStroke} />
      </View>
      <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
        {title}
      </AppText>
      {right}
    </View>
  );
}

/**
 * Mockup 24: Bills and recurring. This month's bills and repeating payments: what's paid,
 * what's due (with a Paid button) and what's coming. Tap one to change or stop it.
 */
export function BillsScreen() {
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const uid = session?.user.uid ?? '';
  useT();
  const today = useToday();
  const month = monthOfDateKey(today);
  const recurring = useRecurring(hid);
  const entries = useEntriesInMonth(hid, month);
  // Each list shows 10 at a time.
  const [pagesNow, setPagesNow] = useState(1);
  const [pagesLater, setPagesLater] = useState(1);
  // The bill whose Paid was tapped: its popup asks what was really paid.
  const [paying, setPaying] = useState<RecurringItem | null>(null);
  const [changing, setChanging] = useState<{ item: RecurringItem; entry: Entry } | null>(null);
  // The total counts up from $0 each time the page comes into view.
  const [visits, setVisits] = useState(0);
  useFocusEffect(useCallback(() => setVisits((n) => n + 1), []));
  const large = useLargeText();

  if (!session) return null;
  const items = recurring ?? [];
  const lines = billsForMonth(items, entries ?? [], month, today);
  const totals = billTotals(lines);
  const nextMonth = addMonthsToKey(month, 1);
  const later = billsNextMonth(items, nextMonth, { entries: entries ?? [], today });
  const laterTotal = billTotals(later);
  const monthTotal = totals.paidCents + totals.leftCents;
  const paycheck = nextPaycheckLine(items, (d) => formatDate(parseDateKey(d), t('dates.monthDay')));

  return (
    <Screen backdrop={<WashBackdrop color={colors.mintWash} />}>
      <PaidSheet hid={hid} uid={uid} today={today} item={paying} onClose={() => setPaying(null)} />
      <ChangePaidSheet hid={hid} editing={changing} onClose={() => setChanging(null)} />
      <NavHeader
        title={t('bills.title')}
        left={{ label: t('common.back'), onPress: () => goBack('/') }}
        right={{ label: t('common.add'), onPress: () => router.push('/bills/new') }}
      />
      <Rise order={0}>
        <Card tone="green" style={styles.hero}>
          <HeroGradient />
          <View style={styles.heroTop}>
            <AppText variant="label" color="onGreenMuted" style={styles.flex}>
              {t('bills.billsIn', { month: monthInText(month, 'MMMM') })}
            </AppText>
            {monthTotal > 0 && totals.leftCents === 0 ? (
              <View style={styles.allPaid}>
                <CircleCheck size={14} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
                <AppText variant="label" color="evergreen">
                  {t('bills.allPaid')}
                </AppText>
              </View>
            ) : null}
          </View>
          <CountUpMoney key={visits} cents={monthTotal} whole color="white" variant="display" />
          {monthTotal > 0 ? (
            // How much of the month's bills is paid already.
            <View
              style={styles.bar}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <View style={[styles.barFill, { flex: totals.paidCents }]} />
              <View style={[styles.barLeft, { flex: totals.leftCents }]} />
            </View>
          ) : null}
          <View style={large ? styles.statsStacked : styles.stats}>
            <HeroStat label={t('bills.paidThisMonth')} cents={totals.paidCents} large={large} />
            <HeroStat label={t('bills.stillToPay')} cents={totals.leftCents} large={large} warm />
          </View>
        </Card>
      </Rise>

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
            title={t('bills.emptyTitle')}
            body={t('bills.emptyBody')}
            actionLabel={t('bills.addBill')}
            onAction={() => router.push('/bills/new')}
          />
        </Card>
      ) : (
        lines.length > 0 && (
          <Rise order={1}>
            <View style={styles.section}>
              <SectionTitle icon={ReceiptText} tint="amber" title={t('bills.thisMonth')} />
              <Card flush>
                {pageOf(lines, pagesNow).map((line, index) => (
                  <BillLineRow
                    key={`${line.item.id}-${line.date}`}
                    line={line}
                    divider={index > 0}
                    onPaid={() => setPaying(line.item)}
                    onPaidTap={() => askAboutPaid(line, setChanging, hid)}
                  />
                ))}
                <ViewMore
                  hidden={lines.length - pageOf(lines, pagesNow).length}
                  onPress={() => setPagesNow(pagesNow + 1)}
                />
              </Card>
            </View>
          </Rise>
        )
      )}

      {later.length > 0 ? (
        <Rise order={2}>
          <View style={styles.section}>
            <SectionTitle
              icon={CalendarClock}
              tint="blue"
              title={t('bills.comingIn', { month: monthInText(nextMonth, 'MMMM') })}
              right={
                large ? undefined : (
                  <Money cents={laterTotal.paidCents + laterTotal.leftCents} whole />
                )
              }
            />
            {large ? <Money cents={laterTotal.paidCents + laterTotal.leftCents} whole /> : null}
            <Card flush>
              {pageOf(later, pagesLater).map((line, index) => (
                <BillLineRow
                  key={`${line.item.id}-${line.date}`}
                  line={line}
                  divider={index > 0}
                  onPaid={() => undefined}
                  onPaidTap={() => askAboutPaid(line, setChanging, hid)}
                />
              ))}
              <ViewMore
                hidden={later.length - pageOf(later, pagesLater).length}
                onPress={() => setPagesLater(pagesLater + 1)}
              />
            </Card>
          </View>
        </Rise>
      ) : null}

      {paycheck ? (
        <Rise order={3}>
          <Pressable
            accessibilityRole="link"
            accessibilityHint={t('bills.opensPaychecks')}
            onPress={() => router.push('/paychecks')}
            style={({ pressed }) => [styles.note, pressed && styles.notePressed]}
          >
            <View
              style={styles.noteIcon}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <RefreshCw
                size={sizes.iconSmall}
                color={colors.evergreen}
                strokeWidth={sizes.iconStroke}
              />
            </View>
            <AppText variant="caption" color="inkMuted" style={styles.flex}>
              {paycheck}{' '}
              <AppText variant="caption" color="evergreen" style={styles.link}>
                {t('bills.seePaychecks')}
              </AppText>
            </AppText>
          </Pressable>
        </Rise>
      ) : null}
    </Screen>
  );
}

/** A number under the total, white on green like Home's money card. */
function HeroStat({
  label,
  cents,
  large,
  warm,
}: {
  label: string;
  cents: number;
  large: boolean;
  /** Still to pay: a harvest dot, like the unpaid part of the bar. */
  warm?: boolean;
}) {
  return (
    <View style={large ? styles.statRow : styles.stat}>
      <View style={styles.statLabel}>
        <View style={[styles.dot, warm ? styles.dotWarm : styles.dotPaid]} />
        <AppText variant="small" color="onGreenMuted">
          {label}
        </AppText>
      </View>
      <Money cents={cents} whole color="white" variant="bodyStrong" />
    </View>
  );
}

/**
 * A paid bill tapped (Josue's request: Paid tapped by mistake, or the wrong amount typed): its
 * payment can get another amount, or, for the bill's last payment logged this month, be taken
 * back so the bill is due again (here and on Home). Older payments are changed in All entries.
 */
function askAboutPaid(
  line: BillLine,
  setChanging: (editing: { item: RecurringItem; entry: Entry } | null) => void,
  hid: string,
) {
  const { entry, item } = line;
  if (!entry) return;
  const change = () => setChanging({ item, entry });
  const amount = formatMoney(entry.amountCents);
  const paidOn = formatDate(parseDateKey(entry.date), t('dates.monthDay'));
  if (!line.canUndo) {
    change();
    return;
  }
  showDialog({
    tone: 'question',
    title: t('bills.paidAskTitle', { name: item.name }),
    message: t('bills.paidAskBody', { amount, date: paidOn }),
    confirm: { label: t('bills.changeAmount'), onPress: change },
    cancel: {
      label: t('bills.markUnpaid'),
      onPress: () =>
        confirmDanger({
          title: t('bills.unpaidTitle', { name: item.name }),
          message: t('bills.unpaidBody', {
            amount,
            month: monthInText(entry.month, 'MMMM'),
            name: item.name,
            date: formatDate(parseDateKey(line.date), t('dates.monthDay')),
          }),
          confirmLabel: t('bills.markUnpaid'),
          onConfirm: () =>
            deleteEntry(hid, entry, { id: item.id, nextDate: line.date }).catch(
              reportWriteError('deleteEntry'),
            ),
        }),
    },
    dismissible: true,
    // Tapping outside just closes it: it must never mean "Mark as not paid".
    dismiss: { label: t('common.cancel') },
  });
}

function BillLineRow({
  line,
  divider,
  onPaid,
  onPaidTap,
}: {
  line: BillLine;
  divider: boolean;
  onPaid: () => void;
  /** A paid line with this month's payment: change it or mark it not paid. */
  onPaidTap: () => void;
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
    line.entry ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('bills.paidOptions', { name: line.item.name })}
        onPress={onPaidTap}
        hitSlop={6}
        style={({ pressed }) => [styles.status, styles.paidDone, pressed && styles.pressed]}
      >
        <Check size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
        <AppText variant="label" color="evergreen">
          {t('bills.paid')}
        </AppText>
        <ChevronDown
          size={sizes.iconSmall}
          color={colors.evergreen}
          strokeWidth={sizes.iconStroke}
        />
      </Pressable>
    ) : (
      <View style={styles.status}>
        <Check size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
        <AppText variant="label" color="evergreen">
          {t('bills.paid')}
        </AppText>
      </View>
    )
  ) : line.canPay ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('bills.markPaid', { name: line.item.name })}
      onPress={onPaid}
      hitSlop={6}
      style={({ pressed }) => [styles.paidButton, pressed && styles.pressed]}
    >
      <AppText variant="label" color="evergreen">
        {t('bills.paid')}
      </AppText>
    </Pressable>
  ) : (
    <AppText variant="caption" color={late ? 'amberInk' : 'inkMuted'}>
      {late ? t('bills.late') : t('bills.upcoming')}
    </AppText>
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={t('bills.changeOrStop')}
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
  hero: { gap: space.sm },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  allPaid: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.mintWash,
  },
  bar: {
    flexDirection: 'row',
    height: 8,
    borderRadius: radius.pill,
    overflow: 'hidden',
    backgroundColor: colors.evergreen700,
  },
  barFill: { backgroundColor: colors.mintWash },
  barLeft: { backgroundColor: colors.harvest },
  stats: { flexDirection: 'row', marginTop: space.xs },
  statsStacked: { marginTop: space.xs, gap: space.xs },
  stat: { flex: 1, gap: 2 },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
  statLabel: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotPaid: { backgroundColor: colors.mintWash },
  dotWarm: { backgroundColor: colors.harvest },
  roundIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notePressed: { opacity: 0.7 },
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
  paidDone: {
    minHeight: 36,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: colors.mintWash,
  },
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
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: sizes.touchTarget,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.mintWash,
  },
  link: { textDecorationLine: 'underline' },
});
