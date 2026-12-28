import { PenLine, Sparkles } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet } from 'react-native';

import { AppText, OptionModal } from '@/components';
import { useCoachOn } from '@/lib/appConfig';
import { pickQuestions } from '@/lib/coach';
import { useT } from '@/lib/i18n';
import { colors, radius, sizes, space } from '@/theme';

import { askCoachHere } from './openCoach';

/** The "Ask my own question" row's value (never a question's text). */
const OWN = '\u0000own';
/** iOS can't open Coach while the question list is still sliding away. */
/** Questions in the list (from the page's pool). */
const QUESTIONS_SHOWN = 3;
const AFTER_CLOSE_MS = Platform.OS === 'ios' ? 350 : 0;

/**
 * The floating "Ask Coach" button on a page (Screen's `floating`). Tapping it lists questions
 * about that page and "Ask my own question"; a pick opens Coach over the page, which stays as
 * it was underneath. Hidden while Coach is resting (admin dashboard).
 */
export function AskCoachButton({ title, questions }: { title: string; questions: string[] }) {
  const t = useT();
  const coachOn = useCoachOn();
  const [open, setOpen] = useState(false);
  // Picked each time the list opens (Josue's rule: not the same every time): the first
  // question (it carries what's on the page) and two others at random.
  const [shown, setShown] = useState<string[]>([]);
  if (!coachOn) return null;

  function pick(value: string) {
    setOpen(false);
    setTimeout(() => askCoachHere(value === OWN ? undefined : value), AFTER_CLOSE_MS);
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('coach.askCoachButton')}
        accessibilityHint={t('coach.askCoachHint')}
        onPress={() => {
          setShown(pickQuestions(questions, QUESTIONS_SHOWN, { keepFirst: true }));
          setOpen(true);
        }}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <Sparkles size={sizes.iconSmall} color={colors.harvest} strokeWidth={sizes.iconStroke} />
        <AppText variant="bodyStrong" color="white">
          {t('coach.askCoachButton')}
        </AppText>
      </Pressable>
      <OptionModal
        visible={open}
        title={title}
        value={null}
        options={[
          ...shown.map((question) => ({ value: question, label: question, icon: Sparkles })),
          { value: OWN, label: t('coach.askOwn'), icon: PenLine },
        ]}
        onPick={pick}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: sizes.touchTarget + 4,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    // The same see-through green as the floating main button, on iPhone and Android (Josue’s
    // choice). No shadow: behind see-through green it shows as a grey square on Android.
    backgroundColor: colors.evergreenGlass,
  },
  pressed: { opacity: 0.85 },
});
