import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Card } from '@/components';
import { colors, sizes, space } from '@/theme';

import { openCoach } from './openCoach';
import { SparkleMark } from './SparkleMark';
import { useCoachOn } from '@/lib/appConfig';
import { useT } from '@/lib/i18n';

/**
 * Home, under the money card: "Ask Coach", with a question to try (Home picks a different one
 * each time it opens). Opens Coach on a new chat; nothing is sent.
 */
export function AskCoachCard({ question }: { question?: string | null }) {
  const t = useT();
  // Hidden while Coach is resting (admin dashboard).
  const coachOn = useCoachOn();
  if (!coachOn) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('cards.askCoach')}
      accessibilityHint={t('cards.askCoachHint')}
      onPress={() => openCoach()}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Card style={styles.card}>
        <SparkleMark />
        <View style={styles.text}>
          <AppText variant="bodyStrong">{t('cards.askCoach')}</AppText>
          <AppText variant="caption" color="inkMuted">
            {question ? t('cards.askCoachQuoted', { question }) : t('cards.askCoachExample')}
          </AppText>
        </View>
        <ChevronRight
          size={sizes.iconSmall}
          color={colors.inkMuted}
          strokeWidth={sizes.iconStroke}
        />
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  text: { flex: 1, gap: 2 },
  pressed: { opacity: 0.7 },
});
