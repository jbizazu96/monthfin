import { Sparkles } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components';
import { colors, radius, sizes, space } from '@/theme';
import type { MonthKey } from '@/types';

import { openCoach } from './openCoach';
import { usePickedQuestions } from './usePickedQuestions';
import { useCoachOn } from '@/lib/appConfig';
import { monthInText } from '@/lib/money';
import { useT } from '@/lib/i18n';

/** How many chips show (picked from the pool each time). */
const CHIPS_SHOWN = 2;

/** Activity: "Ask Coach about December" with question chips. A chip opens Coach and sends it. */
export function CoachChips({
  month,
  questions,
  title,
  keepFirst = false,
}: {
  month: MonthKey;
  questions: string[];
  /** Heading; "Ask Coach about <month>" by default. */
  title?: string;
  /** Always show the pool's first question (the tapped day's own facts). */
  keepFirst?: boolean;
}) {
  const t = useT();
  // Two of the pool at random, different from one visit to the next (Josue's rule).
  const shown = usePickedQuestions(questions, CHIPS_SHOWN, { keepFirst });
  // Hidden while Coach is resting (admin dashboard).
  const coachOn = useCoachOn();
  if (shown.length === 0 || !coachOn) return null;
  return (
    <View style={styles.box}>
      <View style={styles.title}>
        <Sparkles size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
        <AppText variant="label" color="evergreen" accessibilityRole="header">
          {title ?? t('activity.askCoachAbout', { month: monthInText(month, 'MMMM') })}
        </AppText>
      </View>
      <View style={styles.chips}>
        {shown.map((question) => (
          <Pressable
            key={question}
            accessibilityRole="button"
            accessibilityLabel={question}
            accessibilityHint={t('activity.asksThis')}
            onPress={() => openCoach(question)}
            style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
          >
            <AppText variant="label">{question}</AppText>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: colors.mintWash,
    borderRadius: radius.lg,
    padding: space.lg,
    gap: space.md,
  },
  title: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    minHeight: sizes.touchTarget,
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
});
