import { router } from 'expo-router';
import { ChevronRight, PiggyBank } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  LoadingScreen,
  Money,
  NavHeader,
  Screen,
  ViewMore,
} from '@/components';
import { DebtLine } from '@/features/debts/DebtLine';
import { debtRows } from '@/features/debts/logic';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { pageOf } from '@/lib/hooks/usePaged';
import { useAccounts, useBalanceEntries, useGoals, useRecurring } from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import { formatMoney } from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';

import { savingsRows, type SavingsRow } from './logic';
import { useOrphanSavingsCleanup } from '@/features/goals/useOrphanSavingsCleanup';
import { t, useT } from '@/lib/i18n';

/**
 * Debts and savings (from Profile): every debt with what's left and its debt-free date, and
 * every savings account with its balance. Debts open Debt detail; savings open Goals.
 */
export function AccountsScreen() {
  useT();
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
  if (!session) return null;
  if (!accounts || !entries || !recurring || !goals) return <LoadingScreen />;

  const debts = debtRows(accounts, entries, recurring, month);
  const savings = savingsRows(accounts, entries, goals);
  const debtLeft = debts.reduce((sum, row) => sum + row.leftCents, 0);
  const saved = savings.reduce((sum, row) => sum + row.balanceCents, 0);

  return (
    <Screen>
      <NavHeader
        title={t('accounts.title')}
        left={{ label: t('accounts.profile'), onPress: () => goBack() }}
      />

      <View style={styles.heading}>
        <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
          {t('accounts.debts')}
        </AppText>
        {debts.length > 0 ? <Money cents={debtLeft} whole /> : null}
      </View>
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
        <AppText color="inkMuted">{t('accounts.noDebts')}</AppText>
      )}
      <Button
        variant="secondary"
        label={t('accounts.addDebt')}
        accessibilityHint={t('accounts.addDebtHint')}
        onPress={() => router.push({ pathname: '/bills/new', params: { kind: 'debt' } })}
      />

      <View style={styles.heading}>
        <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
          {t('accounts.savings')}
        </AppText>
        {savings.length > 0 ? <Money cents={saved} whole /> : null}
      </View>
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
        <AppText color="inkMuted">{t('accounts.noSavings')}</AppText>
      )}
      <Button
        variant="secondary"
        label={t('accounts.newGoal')}
        onPress={() => router.push('/goals/new')}
      />
    </Screen>
  );
}

function SavingsLine({ row, divider }: { row: SavingsRow; divider: boolean }) {
  const { account, balanceCents, goal } = row;
  const large = useLargeText();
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
        <PiggyBank size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
      </View>
      <View style={styles.flex}>
        <AppText variant="bodyStrong" numberOfLines={large ? undefined : 1}>
          {account.name}
        </AppText>
        <AppText variant="caption" color="inkMuted">
          {goal
            ? t('accounts.goal', { amount: formatMoney(goal.targetCents, { whole: true }) })
            : t('accounts.savingsAccount')}
        </AppText>
        {large ? <Money cents={balanceCents} whole /> : null}
      </View>
      {large ? null : <Money cents={balanceCents} whole />}
      <ChevronRight size={sizes.icon} color={colors.inkMuted} strokeWidth={sizes.iconStroke} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: space.md },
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
  icon: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.mintWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
