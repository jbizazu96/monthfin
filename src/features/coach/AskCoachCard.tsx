import { ChevronRight, Sparkles } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Card } from '@/components';
import { colors, radius, sizes, space } from '@/theme';

import { openCoach } from './openCoach';

/** Home, under the money card: "Ask Coach". Opens Coach on a new chat (nothing is sent). */
export function AskCoachCard() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Ask Coach"
      accessibilityHint="Opens Coach, where you can ask about your money"
      onPress={() => openCoach()}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Card style={styles.card}>
        <View style={styles.mark}>
          <Sparkles size={sizes.iconSmall} color={colors.harvest} strokeWidth={sizes.iconStroke} />
        </View>
        <View style={styles.text}>
          <AppText variant="bodyStrong">Ask Coach</AppText>
          <AppText variant="caption" color="inkMuted">
            “How am I doing this month?”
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
  mark: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.evergreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2 },
  pressed: { opacity: 0.7 },
});
