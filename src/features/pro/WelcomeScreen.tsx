import { router, useLocalSearchParams } from 'expo-router';
import { Check, Sparkles } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Screen } from '@/components';
import { freeRuleText } from '@/features/coach/logic';
import { PRO_PLANS } from '@/lib/plans';
import { useHousehold } from '@/lib/session';
import { colors, sizes, space } from '@/theme';
import { t, useT } from '@/lib/i18n';

/**
 * After buying MonthFin Pro: a small celebration with what's now included. A Couple owner
 * without a partner yet is offered "Invite your partner" (the one-time code).
 */
export function WelcomeScreen() {
  useT();
  const { plan: planId } = useLocalSearchParams<{ plan?: string }>();
  const session = useHousehold();
  const plan = PRO_PLANS.find((p) => p.id === planId) ?? PRO_PLANS[1];
  const invite =
    plan.id === 'couple' &&
    !!session &&
    session.household.ownerId === session.user.uid &&
    session.household.memberIds.length < 2;

  return (
    <Screen
      tone="green"
      footer={
        <>
          {invite ? (
            <Button
              variant="celebration"
              label={t('pro.invitePartner')}
              onPress={() => router.replace('/settings/invite')}
            />
          ) : (
            <Button
              variant="celebration"
              label={t('common.done')}
              onPress={() => router.dismissTo('/')}
            />
          )}
          {invite ? (
            <Button
              variant="textOnGreen"
              label={t('pro.later')}
              onPress={() => router.dismissTo('/')}
            />
          ) : null}
        </>
      }
    >
      <View style={styles.center}>
        <View style={styles.ring} importantForAccessibility="no-hide-descendants">
          <Sparkles size={sizes.icon * 3} color={colors.white} strokeWidth={2} />
        </View>
        <AppText variant="label" color="harvest" style={styles.eyebrow}>
          {plan.pro ? t('pro.welcomeEyebrow') : t('pro.welcomeBasicEyebrow')}
        </AppText>
        <AppText variant="h1" color="white" align="center" accessibilityRole="header">
          {t('pro.youreOn', { plan: plan.name })}
        </AppText>
        <AppText color="onGreenMuted" align="center">
          {invite ? t('pro.shareCode') : t('pro.thanks')}
        </AppText>
        <View style={styles.features}>
          {plan.features.map((feature) => (
            <View key={feature} style={styles.feature}>
              <Check size={sizes.iconSmall} color={colors.harvest} strokeWidth={sizes.iconStroke} />
              <AppText color="white" style={styles.flex}>
                {t(feature, { rule: freeRuleText() })}
              </AppText>
            </View>
          ))}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.lg,
    paddingTop: space.xxl * 2,
  },
  ring: {
    width: 128,
    height: 128,
    borderRadius: 64,
    borderWidth: 8,
    borderColor: colors.harvest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { letterSpacing: 1.5 },
  features: { gap: space.sm, alignSelf: 'stretch' },
  feature: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  flex: { flex: 1 },
});
