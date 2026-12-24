import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Screen } from '@/components';
import { COACH_FREE_QUESTIONS, COACH_LIMITS } from '@/lib/coach';
import { colors, space } from '@/theme';

import { CoachMark } from './ChatParts';
import { t, useT } from '@/lib/i18n';

/**
 * First open only: what Coach sees (notes of the biggest over-plan entries included, Josue's
 * choice) and never sees, who answers, and that it isn't advice. Agreeing saves
 * users/{uid}.coachConsentAt; nothing goes to Coach before.
 */
export function MeetCoach({
  onAgree,
  onNotNow,
  inSheet = false,
}: {
  onAgree: () => void;
  onNotNow: () => void;
  /** Opened over another page (Ask Coach button), not in the tab. */
  inSheet?: boolean;
}) {
  useT();
  return (
    <Screen
      underTabBar={!inSheet}
      edges={inSheet ? ['top', 'bottom'] : ['top']}
      footer={
        <>
          <Button
            label={
              COACH_LIMITS.paywall
                ? t('coach.tryFree', { count: COACH_FREE_QUESTIONS })
                : t('coach.start')
            }
            onPress={onAgree}
          />
          <Button variant="text" label={t('coach.notNow')} onPress={onNotNow} />
        </>
      }
    >
      <CoachMark />
      <View style={styles.intro}>
        <AppText variant="h1" accessibilityRole="header">
          {t('coach.meet')}
        </AppText>
        <AppText color="inkMuted">{t('coach.meetBody')}</AppText>
      </View>

      <Card style={styles.card}>
        <View style={styles.block}>
          <AppText variant="label" color="evergreen">
            {t('coach.sees')}
          </AppText>
          <AppText>{t('coach.seesBody')}</AppText>
        </View>
        <View style={styles.divider} />
        <View style={styles.block}>
          <AppText variant="label" color="amberInk">
            {t('coach.notSees')}
          </AppText>
          <AppText>{t('coach.notSeesBody')}</AppText>
        </View>
      </Card>

      <Card tone="mint">
        <AppText>{t('coach.claude')}</AppText>
      </Card>

      <AppText variant="caption" color="inkMuted">
        {t('coach.advice')}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.sm },
  card: { gap: space.md },
  block: { gap: space.xs },
  divider: { height: 1, backgroundColor: colors.divider },
});
