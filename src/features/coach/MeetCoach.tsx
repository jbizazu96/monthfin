import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, CheckRow, Screen } from '@/components';
import { COACH_FREE_QUESTIONS, COACH_LIMITS } from '@/lib/coach';
import { colors, space } from '@/theme';

import { CoachMark } from './ChatParts';
import { t, useT } from '@/lib/i18n';

/**
 * First open only: what Coach sees and never sees, who answers, and that it isn't advice. It
 * also asks about notes up front (off unless they tick it; it can be changed later in Past
 * chats). Agreeing saves users/{uid}.coachConsentAt and coachNotes; nothing goes to Coach before.
 */
export function MeetCoach({
  onAgree,
  onNotNow,
}: {
  onAgree: (notes: boolean) => void;
  onNotNow: () => void;
}) {
  useT();
  const [notes, setNotes] = useState(false);
  return (
    <Screen
      edges={['top']}
      footer={
        <>
          <Button
            label={
              COACH_LIMITS.paywall
                ? t('coach.tryFree', { count: COACH_FREE_QUESTIONS })
                : t('coach.start')
            }
            onPress={() => onAgree(notes)}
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

      <Card flush>
        <CheckRow
          title={t('coach.notes')}
          subtitle={t('coach.notesMeet')}
          checked={notes}
          onToggle={() => setNotes(!notes)}
          checkboxSide="right"
        />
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
