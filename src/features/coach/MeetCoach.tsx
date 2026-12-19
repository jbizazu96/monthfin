import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, CheckRow, Screen } from '@/components';
import { COACH_FREE_QUESTIONS, COACH_LIMITS } from '@/lib/coach';
import { colors, space } from '@/theme';

import { CoachMark } from './ChatParts';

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
  const [notes, setNotes] = useState(false);
  return (
    <Screen
      edges={['top']}
      footer={
        <>
          <Button
            label={
              COACH_LIMITS.paywall
                ? `Try ${COACH_FREE_QUESTIONS} free questions a month`
                : 'Start with Coach'
            }
            onPress={() => onAgree(notes)}
          />
          <Button variant="text" label="Not now" onPress={onNotNow} />
        </>
      }
    >
      <CoachMark />
      <View style={styles.intro}>
        <AppText variant="h1" accessibilityRole="header">
          Meet Coach
        </AppText>
        <AppText color="inkMuted">
          Ask anything about your money. Coach answers in plain words, using your own MonthFin
          numbers.
        </AppText>
      </View>

      <Card style={styles.card}>
        <View style={styles.block}>
          <AppText variant="label" color="evergreen">
            What Coach sees
          </AppText>
          <AppText>
            Your household’s totals for this month, plan vs actual per category, debt and savings
            balances, your goals, and the last 3 months. That includes what your partner logs.
          </AppText>
        </View>
        <View style={styles.divider} />
        <View style={styles.block}>
          <AppText variant="label" color="amberInk">
            What it doesn’t see
          </AppText>
          <AppText>
            People’s names, emails, or bank details. Single entries and notes only if you choose
            below. MonthFin has no bank connection.
          </AppText>
        </View>
      </Card>

      <Card flush>
        <CheckRow
          title="Let Coach see notes"
          subtitle="Helps Coach explain where the money went. For categories over their plan, Coach also gets the biggest entries this month: amount and note, including notes your partner typed. No names or dates. You can change this later in Past chats."
          checked={notes}
          onToggle={() => setNotes(!notes)}
          checkboxSide="right"
        />
      </Card>

      <Card tone="mint">
        <AppText>
          To answer, your question and these totals are sent to Claude, an AI model made by
          Anthropic. MonthFin never sells your data.
        </AppText>
      </Card>

      <AppText variant="caption" color="inkMuted">
        Coach gives general guidance, not financial, tax or legal advice.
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
