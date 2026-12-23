import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components';
import { setRememberedLanguage, setStartLanguage, useLanguage, useT } from '@/lib/i18n';
import { writeDeviceLanguage } from '@/lib/i18n/deviceLanguage';
import type { Language } from '@/types';
import { colors, radius, space } from '@/theme';

/** Each language in its own words, so anyone can find theirs. */
const OPTIONS: { value: Language; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'fr', label: 'Français' },
];

/**
 * The sign-in screen's English · Français switch. It starts on the last language picked on
 * this phone (else the phone's own); a tap
 * changes the app at once and is saved to the account when it's created (LanguageSync). Later
 * changes are in Profile → Your account → Language.
 */
export function LanguageToggle() {
  const t = useT();
  const language = useLanguage();
  return (
    <View
      style={styles.row}
      accessibilityRole="radiogroup"
      accessibilityLabel={t('language.title')}
    >
      {OPTIONS.map((option) => {
        const selected = option.value === language;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={option.label}
            onPress={() => {
              setStartLanguage(option.value);
              // Remembered on the phone too, so it's still the language after a restart.
              setRememberedLanguage(option.value);
              writeDeviceLanguage(option.value);
            }}
            hitSlop={6}
            style={[styles.option, selected && styles.selected]}
          >
            <AppText variant="label" color={selected ? 'evergreen' : 'inkMuted'}>
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: space.xs,
    padding: space.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.track,
  },
  option: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
  },
  selected: { backgroundColor: colors.card },
});
