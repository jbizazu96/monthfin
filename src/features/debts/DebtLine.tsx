import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, CategoryIcon, Money, ProgressBar } from '@/components';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { formatMoney, monthInText, progressPercent } from '@/lib/money';
import { colors, sizes, space } from '@/theme';

import type { DebtRow } from './logic';
import { useT } from '@/lib/i18n';

/** One debt: what's left, when it'll be paid off and how much is paid (a bar). Opens Debt detail. */
export function DebtLine({ row, divider }: { row: DebtRow; divider: boolean }) {
  const large = useLargeText();
  const t = useT();
  const { account, leftCents, debtFreeMonth, share, paceCents, real } = row;
  // Where the date comes from: what was really paid lately, or the set payment for a new debt.
  const pace = real
    ? paceCents > 0
      ? t('activity.paceReal', { amount: formatMoney(paceCents, { whole: true }) })
      : t('activity.paceNone')
    : paceCents > 0
      ? t('activity.paceSet', { amount: formatMoney(paceCents, { whole: true }) })
      : null;
  const percent = progressPercent(share);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('activity.debtLeft', {
        name: account.name,
        amount: formatMoney(leftCents, { whole: true }),
      })}${leftCents > 0 ? `, ${t('activity.paidOffShare', { percent })}` : ''}`}
      accessibilityHint={t('home.goalHintDebt')}
      onPress={() => router.push({ pathname: '/debts/[id]', params: { id: account.id } })}
      style={({ pressed }) => [
        styles.debtLine,
        divider && styles.divider,
        pressed && styles.pressed,
      ]}
    >
      <CategoryIcon type="debt_payment" name={account.name} accountType={account.type} />
      <View style={styles.flex}>
        <AppText variant="bodyStrong" numberOfLines={large ? undefined : 1}>
          {account.name}
        </AppText>
        <AppText variant="caption" color="inkMuted">
          {leftCents <= 0
            ? t('activity.paidOff')
            : `${
                debtFreeMonth
                  ? t('activity.debtFree', { month: monthInText(debtFreeMonth, 'MMM yyyy') })
                  : t('activity.noPayoff')
              } · ${t('activity.paidOffShare', { percent })}`}
        </AppText>
        {leftCents > 0 && pace ? (
          <AppText variant="caption" color="inkMuted">
            {pace}
          </AppText>
        ) : null}
        {leftCents > 0 ? (
          <ProgressBar
            value={share}
            height={6}
            style={styles.bar}
            accessibilityLabel={t('activity.paidOffShare', { percent })}
          />
        ) : null}
        {large ? <Money cents={leftCents} whole /> : null}
      </View>
      {large ? null : <Money cents={leftCents} whole />}
      <ChevronRight size={sizes.icon} color={colors.inkMuted} strokeWidth={sizes.iconStroke} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: { marginTop: space.xs },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
  pressed: { backgroundColor: colors.mintWash },
  debtLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 56,
  },
});
