import { router, useLocalSearchParams } from 'expo-router';
import { Check, RefreshCw } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, LoadingScreen, Money, ProgressBar, Screen } from '@/components';
import { useAccounts, useBalanceEntries } from '@/lib/firebase';
import { formatMoney, isValidDateKey } from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';

import { DebtGoneView } from '@/features/debtPlan/DebtGoneView';

import { paymentResult, shortDate } from './logic';

/**
 * Mockup 20: Payment saved. Celebrates the payment: the balance before and after (this debt
 * and all debts), how much is paid off, and the next 10% milestone. Balances come from the
 * entries on the phone, which already include the payment (Firestore applies it locally).
 */
export function PaymentSavedScreen() {
  const params = useLocalSearchParams<{ id: string; amount?: string; repeat?: string }>();
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const accounts = useAccounts(hid);
  const entries = useBalanceEntries(hid);

  const amount = Math.max(0, Math.round(Number(params.amount) || 0));
  const account = accounts?.find((a) => a.id === params.id);
  if (!session) return null;
  if (!accounts || !entries || !account) return <LoadingScreen tone="green" />;

  const result = paymentResult(account, accounts, entries, amount);
  // The payment finished this debt: celebrate it (and the rollover) instead.
  if (result.afterCents <= 0 && result.beforeCents > 0) {
    return <DebtGoneView account={account} beforeCents={result.beforeCents} />;
  }
  const percent = Math.round(result.share * 100);
  const name = account.name.toLowerCase();
  const repeatOn = params.repeat && isValidDateKey(params.repeat) ? params.repeat : null;

  return (
    <Screen
      footer={
        <>
          <Button label="Done" onPress={() => router.back()} />
          <Button
            label={`See ${name}`}
            variant="text"
            onPress={() =>
              router.dismissTo({ pathname: '/debts/[id]', params: { id: account.id } })
            }
          />
        </>
      }
    >
      <View style={styles.top}>
        <View style={styles.badge} importantForAccessibility="no-hide-descendants">
          <Check size={sizes.icon + 6} color={colors.harvest} strokeWidth={3} />
        </View>
        <AppText variant="h1" accessibilityRole="header">
          {formatMoney(amount, { whole: amount % 100 === 0 })} paid toward your {name}
        </AppText>
      </View>

      <Card style={styles.card}>
        <BeforeAfter label={account.name} before={result.beforeCents} after={result.afterCents} />
        <BeforeAfter
          label="All debts"
          before={result.totalBeforeCents}
          after={result.totalAfterCents}
        />
        <View style={styles.paidOff}>
          <View style={styles.row}>
            <AppText variant="caption" color="inkMuted" style={styles.flex}>
              {account.name} paid off
            </AppText>
            <AppText variant="label" color="evergreen">
              {percent}%
            </AppText>
          </View>
          <ProgressBar value={result.share} accessibilityLabel={`${percent}% paid off`} />
          <AppText variant="caption" color="inkMuted">
            {result.milestone
              ? `Next milestone: ${result.milestone.percent}%, just ${formatMoney(result.milestone.awayCents, { whole: true })} away`
              : 'All paid off. Amazing work!'}
          </AppText>
        </View>
      </Card>

      {repeatOn ? (
        <Card tone="mint" style={styles.note}>
          <RefreshCw size={18} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
          <AppText style={styles.flex}>
            Set to repeat. We’ll remind you on {shortDate(repeatOn)} and you just tap Paid.
          </AppText>
        </Card>
      ) : null}
    </Screen>
  );
}

/** "Car loan   $11,892 (struck through)  $11,542". */
function BeforeAfter({ label, before, after }: { label: string; before: number; after: number }) {
  const was = formatMoney(Math.max(0, before), { whole: true });
  const now = formatMoney(Math.max(0, after), { whole: true });
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label}: was ${was}, now ${now}`}>
      <AppText color="inkMuted" style={styles.flex} numberOfLines={1}>
        {label}
      </AppText>
      <Money cents={Math.max(0, before)} whole color="inkMuted" style={styles.struck} />
      <Money cents={Math.max(0, after)} whole />
    </View>
  );
}

const styles = StyleSheet.create({
  top: { gap: space.lg, marginTop: space.xxl },
  badge: {
    width: 64,
    height: 64,
    borderRadius: radius.xl,
    backgroundColor: colors.evergreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  struck: { textDecorationLine: 'line-through' },
  paidOff: { gap: space.sm },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.lg },
});
