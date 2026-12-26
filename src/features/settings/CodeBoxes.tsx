import { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { AppText } from '@/components';
import { colors, fonts, radius, space, sizes } from '@/theme';

import { cleanTypedCode, CODE_LENGTH } from './logic';
import { t } from '@/lib/i18n';
import { useRevealWhenMissing } from '@/components/revealMissing';

/**
 * The invite code as 6 boxes, one character each. A see-through text field sits on top of
 * the boxes and takes the typing (and paste); the boxes show what was typed, and a blinking
 * cursor waits in the next empty box.
 */
export function CodeBoxes({
  value,
  onChange,
  error,
  autoFocus,
}: {
  value: string;
  onChange: (code: string) => void;
  error?: boolean;
  /** Open with the cursor in the first box and the keyboard up. */
  autoFocus?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  // The box the next character goes in (the last box once all 6 are typed).
  const current = Math.min(value.length, CODE_LENGTH - 1);
  const revealRef = useRevealWhenMissing(!!error);
  return (
    <View ref={revealRef} style={styles.row}>
      {Array.from({ length: CODE_LENGTH }, (_, index) => {
        const active = focused && index === current;
        return (
          <View
            key={index}
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            style={[styles.box, active && styles.active, error && !active && styles.error]}
          >
            {value[index] ? (
              <AppText style={styles.char} maxFontSizeMultiplier={1.3}>
                {value[index]}
              </AppText>
            ) : active ? (
              <Cursor />
            ) : null}
          </View>
        );
      })}
      <TextInput
        value={value}
        onChangeText={(text) => onChange(cleanTypedCode(text))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityLabel={t('invite.code')}
        accessibilityHint={t('invite.codeHint')}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        spellCheck={false}
        caretHidden
        autoFocus={autoFocus}
        // Long enough to paste a code with spaces or dashes in it; cleaned to 6 right away.
        maxLength={12}
        style={styles.input}
      />
    </View>
  );
}

/** A thin blinking bar, like a text cursor (still when the phone asks for less motion). */
function Cursor() {
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (reduceMotion) return;
    opacity.value = withRepeat(
      withSequence(withTiming(0, { duration: 500 }), withTiming(1, { duration: 500 })),
      -1,
    );
    return () => cancelAnimation(opacity);
  }, [opacity, reduceMotion]);
  const blink = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[styles.cursor, blink]} />;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.sm },
  box: {
    flex: 1,
    height: 60,
    maxWidth: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  active: { borderColor: colors.evergreen, borderWidth: 2 },
  error: { borderColor: colors.overBar, borderWidth: sizes.errorBorder },
  char: { fontFamily: fonts.displaySemiBold, fontSize: 26, color: colors.ink },
  cursor: { width: 2, height: 28, borderRadius: 1, backgroundColor: colors.evergreen },
  // Covers the boxes so a tap anywhere focuses it; its own text and caret are invisible.
  input: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, opacity: 0.02 },
});
