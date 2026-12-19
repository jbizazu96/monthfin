import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, LoadingScreen, NavHeader, Screen } from '@/components';
import { showNotice } from '@/lib/dialog';
import { goBack } from '@/lib/navigation';
import { openManageSubscriptions, restorePurchases } from '@/lib/purchases';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';

import { planView, type ProSheetReason } from './logic';
import { ProSheet } from './ProSheet';
import { useProAccess } from './useProAccess';

/**
 * Your plan (Profile → Account): Free or MonthFin Pro Single / Couple, when it renews or ends,
 * what's included, and the buttons that fit: Upgrade, Manage subscription (the store's page:
 * cancelling and switching happen there), Restore purchase. A partner on the owner's Couple
 * plan sees whose plan it is and has nothing to manage.
 */
export function PlanScreen() {
  const session = useHousehold();
  const access = useProAccess();
  const [sheet, setSheet] = useState<ProSheetReason | null>(null);
  if (!session || !access) return <LoadingScreen />;

  const { household, user } = session;
  const nameOf = (id: string | undefined) => (id ? (household.members[id]?.name ?? '') : '');
  const view = planView(access, {
    ownerName: nameOf(household.couple?.ownerId ?? household.ownerId),
    partnerName: nameOf(household.memberIds.find((id) => id !== user.uid)),
    memberCount: household.memberIds.length,
  });

  async function restore() {
    const result = await restorePurchases();
    if (result === 'coming-soon')
      showNotice({
        title: 'Coming soon',
        message:
          'MonthFin Pro isn’t available yet. For now everything is open: enjoy it all for free.',
      });
    else if (result === 'nothing')
      showNotice({
        title: 'Nothing to restore',
        message: 'We didn’t find a MonthFin Pro plan on this App Store or Google Play account.',
      });
    else if (result === 'failed')
      showNotice({
        tone: 'warning',
        title: 'That didn’t go through',
        message: 'Check your connection and try again.',
      });
  }

  return (
    <Screen>
      <NavHeader title="Your plan" left={{ label: 'Profile', onPress: () => goBack() }} />

      <View style={styles.hero}>
        <AppText variant="label" color="harvest" style={styles.eyebrow}>
          YOUR PLAN
        </AppText>
        <AppText variant="h1" color="white" accessibilityRole="header">
          {view.name}
        </AppText>
        {view.tone === 'warning' ? null : <AppText color="onGreenMuted">{view.status}</AppText>}
      </View>
      {view.tone === 'warning' ? (
        <View style={styles.warning}>
          <AppText color="amberInk">{view.status}</AppText>
        </View>
      ) : null}

      <View style={styles.section}>
        <AppText variant="h2" accessibilityRole="header">
          What’s included
        </AppText>
        <Card style={styles.features}>
          {view.features.map((feature) => (
            <View key={feature} style={styles.feature}>
              <Check
                size={sizes.iconSmall}
                color={colors.evergreen}
                strokeWidth={sizes.iconStroke}
              />
              <AppText style={styles.flex}>{feature}</AppText>
            </View>
          ))}
        </Card>
      </View>

      <View style={styles.actions}>
        {view.upgrade ? (
          <Button
            label={
              view.tone === 'warning'
                ? 'Renew Couple'
                : view.upgrade === 'couple'
                  ? 'Upgrade to Couple'
                  : 'See MonthFin Pro'
            }
            onPress={() => setSheet({ kind: view.upgrade === 'couple' ? 'couple' : 'upgrade' })}
          />
        ) : null}
        {view.manage ? (
          <Button
            variant="secondary"
            label="Manage subscription"
            onPress={openManageSubscriptions}
          />
        ) : null}
        {view.switchNote ? (
          <AppText variant="caption" color="inkMuted">
            {view.switchNote}
          </AppText>
        ) : null}
        {view.restore ? <Button variant="text" label="Restore purchase" onPress={restore} /> : null}
        <AppText variant="caption" color="inkMuted" align="center">
          Subscriptions are billed and cancelled through the App Store or Google Play. MonthFin
          never sees your card.
        </AppText>
      </View>

      <ProSheet
        visible={sheet !== null}
        reason={sheet ?? { kind: 'upgrade' }}
        onClose={() => setSheet(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: colors.evergreen,
    borderRadius: radius.xl,
    padding: space.xl,
    gap: space.sm,
  },
  eyebrow: { letterSpacing: 1.5 },
  warning: { backgroundColor: colors.amberWash, borderRadius: radius.lg, padding: space.lg },
  section: { gap: space.sm },
  features: { gap: space.md },
  feature: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  flex: { flex: 1 },
  actions: { gap: space.md },
});
