import { router, useFocusEffect } from 'expo-router';
import { ChevronRight, CreditCard, PiggyBank, type LucideIcon } from 'lucide-react-native';
import { useCallback, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  LoadingScreen,
  Money,
  NavHeader,
  ProgressBar,
  Screen,
  ViewMore,
} from '@/components';
import { DebtLine } from '@/features/debts/DebtLine';
import { debtRows } from '@/features/debts/logic';
import { GoalIcon } from '@/features/goals/GoalIcon';
import { CountUpMoney } from '@/features/home/CountUpMoney';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { pageOf } from '@/lib/hooks/usePaged';
import { useAccounts, useBalanceEntries, useGoals, useRecurring } from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import { formatMoney, progressPercent } from '@/lib/money';
import { originalDebt } from '@/lib/money/debts';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { categoryColors, colors, radius, sizes, space } from '@/theme';

import { savingsRows, type SavingsRow } from './logic';
import { useOrphanSavingsCleanup } from '@/features/goals/useOrphanSavingsCleanup';
import { t, useT } from '@/lib/i18n';

/**
 * Debts and savings (from Profile): every debt with what's left and its debt-free date, and
 * every savings account with its balance. Debts open Debt detail; savings open Goals.
 */
export function AccountsScreen() {
  useT();
  const large = useLargeText();
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const accounts = useAccounts(hid);
  const entries = useBalanceEntries(hid);
  const recurring = useRecurring(hid);
  const goals = useGoals(hid);
  const month = useToday().slice(0, 7);
  useOrphanSavingsCleanup(hid);
  // Each list shows 10 at a time (the totals still count them all).
  const [debtPages, setDebtPages] = useState(1);
  const [savingsPages, setSavingsPages] = useState(1);
  // The numbers on the green card count up again each time the page comes into view.
  const [visits, setVisits] = useState(0);
  useFocusEffect(useCallback(() => setVisits((n) => n + 1), []));
  if (!session) return null;
  if (!accounts || !entries || !recurring || !goals) return <LoadingScreen />;

  const debts = debtRows(accounts, entries, recurring, month);
  const savings = savingsRows(accounts, entries, goals);
  const debtLeft = debts.reduce((sum, row) => sum + row.leftCents, 0);
  const saved = savings.reduce((sum, row) => sum + row.balanceCents, 0);
  // All the debts together: how much of what was borrowed is paid off.
  const borrowed = debts.reduce((sum, row) => sum + originalDebt(row.account, entries), 0);
  const paidShare = borrowed > 0 ? Math.min(1, Math.max(0, 1 - debtLeft / borrowed)) : 0;

  return (
    <Screen backdrop={<WashBackdrop color={colors.mintWash} />}>
      <NavHeader
        title={t('accounts.title')}
        left={{ label: t('accounts.profile'), onPress: () => goBack() }}
      />

      <Rise order={0}>
        <Card tone="green" style={styles.hero}>
          <HeroGradient />
          <View style={large ? styles.statsStacked : styles.stats}>
            <HeroStat
              label={t('accounts.debtLeft')}
              cents={debtLeft}
              replay={visits}
              large={large}
            />
            <HeroStat label={t('accounts.saved')} cents={saved} replay={visits} large={large} />
          </View>
          {borrowed > 0 ? (
            <>
              <View
                style={styles.bar}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                <View style={[styles.barPaid, { flex: paidShare }]} />
                <View style={{ flex: 1 - paidShare }} />
              </View>
              <AppText variant="caption" color="onGreenMuted">
                {t('accounts.paidOff', { percent: progressPercent(paidShare) })}
              </AppText>
            </>
          ) : null}
          <AppText variant="caption" color="onGreenMuted">
            {t('accounts.counts', {
              debts: t('accounts.debtCount', { count: debts.length }),
              savings: t('accounts.savingsCount', { count: savings.length }),
            })}
          </AppText>
        </Card>
      </Rise>

      <Rise order={1}>
        <View style={styles.section}>
          <SectionTitle
            icon={CreditCard}
            tint="blue"
            title={t('accounts.debts')}
            right={debts.length > 0 ? <Money cents={debtLeft} whole /> : null}
          />
          {debts.length > 0 ? (
            <Card flush>
              {pageOf(debts, debtPages).map((row, index) => (
                <DebtLine key={row.account.id} row={row} divider={index > 0} />
              ))}
              <ViewMore
                hidden={debts.length - pageOf(debts, debtPages).length}
                onPress={() => setDebtPages(debtPages + 1)}
              />
            </Card>
          ) : (
            <Card tone="mint">
              <AppText color="inkMuted">{t('accounts.noDebts')}</AppText>
            </Card>
          )}
          <Button
            variant="secondary"
            label={t('accounts.addDebt')}
            accessibilityHint={t('accounts.addDebtHint')}
            onPress={() => router.push({ pathname: '/bills/new', params: { kind: 'debt' } })}
          />
        </View>
      </Rise>

      <Rise order={2}>
        <View style={styles.section}>
          <SectionTitle
            icon={PiggyBank}
            tint="teal"
            title={t('accounts.savings')}
            right={savings.length > 0 ? <Money cents={saved} whole /> : null}
          />
          {savings.length > 0 ? (
            <Card flush>
              {pageOf(savings, savingsPages).map((row, index) => (
                <SavingsLine key={row.account.id} row={row} divider={index > 0} />
              ))}
              <ViewMore
                hidden={savings.length - pageOf(savings, savingsPages).length}
                onPress={() => setSavingsPages(savingsPages + 1)}
              />
            </Card>
          ) : (
            <Card tone="mint">
              <AppText color="inkMuted">{t('accounts.noSavings')}</AppText>
            </Card>
          )}
          <Button
            variant="secondary"
            label={t('accounts.newGoal')}
            onPress={() => router.push('/goals/new')}
          />
        </View>
      </Rise>
    </Screen>
  );
}

/** One number on the green card (side by side, or one per line with large text). */
function HeroStat({
  label,
  cents,
  replay,
  large,
}: {
  label: string;
  cents: number;
  replay: number;
  large: boolean;
}) {
  return (
    <View style={large ? styles.statRow : styles.stat}>
      <AppText variant="label" color="onGreenMuted">
        {label}
      </AppText>
      <CountUpMoney key={replay} cents={cents} whole color="white" variant="h1" />
    </View>
  );
}

/** A section title with a round colored icon and, on the right, its total. */
function SectionTitle({
  icon: Icon,
  tint,
  title,
  right,
}: {
  icon: LucideIcon;
  tint: keyof typeof categoryColors;
  title: string;
  right: ReactNode;
}) {
  const large = useLargeText();
  return (
    <View style={large ? styles.titleStacked : styles.title}>
      <View style={styles.titleLeft}>
        <View
          style={[styles.round, { backgroundColor: categoryColors[tint].bg }]}
          importantForAccessibility="no-hide-descendants"
        >
          <Icon
            size={sizes.iconSmall}
            color={categoryColors[tint].fg}
            strokeWidth={sizes.iconStroke}
          />
        </View>
        <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
          {title}
        </AppText>
      </View>
      {right}
    </View>
  );
}

function SavingsLine({ row, divider }: { row: SavingsRow; divider: boolean }) {
  const { account, balanceCents, goal } = row;
  const large = useLargeText();
  const share = goal && goal.targetCents > 0 ? Math.min(1, balanceCents / goal.targetCents) : 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('accounts.savedLabel', {
        name: account.name,
        amount: formatMoney(balanceCents, { whole: true }),
      })}
      accessibilityHint={t('accounts.showsGoals')}
      onPress={() => router.push('/goals')}
      style={({ pressed }) => [styles.line, divider && styles.divider, pressed && styles.pressed]}
    >
      <View style={styles.icon} importantForAccessibility="no-hide-descendants">
        <GoalIcon goal={goal ?? { type: 'save' }} />
      </View>
      <View style={styles.lineText}>
        <AppText variant="bodyStrong" numberOfLines={large ? undefined : 1}>
          {account.name}
        </AppText>
        <AppText variant="caption" color="inkMuted">
          {goal
            ? t('accounts.goalShare', {
                percent: progressPercent(share),
                amount: formatMoney(goal.targetCents, { whole: true }),
              })
            : t('accounts.savingsAccount')}
        </AppText>
        {goal ? <ProgressBar value={share} tone="evergreen" /> : null}
        {large ? <Money cents={balanceCents} whole /> : null}
      </View>
      {large ? null : <Money cents={balanceCents} whole />}
      <ChevronRight size={sizes.icon} color={colors.inkMuted} strokeWidth={sizes.iconStroke} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { gap: space.sm },
  stats: { flexDirection: 'row', gap: space.lg },
  statsStacked: { gap: space.sm },
  stat: { flex: 1, gap: 2 },
  statRow: { gap: 2 },
  bar: {
    flexDirection: 'row',
    height: 10,
    borderRadius: radius.pill,
    overflow: 'hidden',
    backgroundColor: colors.evergreen700,
    marginTop: space.xs,
  },
  barPaid: { backgroundColor: colors.harvest },
  section: { gap: space.md },
  title: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  titleStacked: { gap: space.xs },
  titleLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  round: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
  pressed: { backgroundColor: colors.mintWash },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 56,
  },
  lineText: { flex: 1, gap: 4 },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.mintWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
