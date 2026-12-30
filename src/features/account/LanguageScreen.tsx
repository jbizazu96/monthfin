import { Check, DollarSign, Languages, Smartphone } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Card, NavHeader, Screen } from '@/components';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { updateMyLanguage } from '@/lib/firebase';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { phoneLanguage, useLanguage, useT } from '@/lib/i18n';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { categoryColors, colors, radius, sizes, space } from '@/theme';
import type { Language } from '@/types';

type LanguageChoice = 'phone' | Language;

/**
 * Profile → Account → Language (its own page, Josue's request): Same as my phone, English or
 * Français. A tap saves it on the account and the app changes at once; there is no Save.
 */
export function LanguageScreen() {
  const t = useT();
  const session = useHousehold();
  const language = useLanguage();
  const large = useLargeText();
  if (!session) return null;
  const choice: LanguageChoice = session.profile.language ?? 'phone';
  const name = (lang: Language) => (lang === 'fr' ? t('language.french') : t('language.english'));
  const phone = phoneLanguage();

  const choices: { value: LanguageChoice; title: string; subtitle: string }[] = [
    {
      value: 'phone',
      title: t('language.phone'),
      subtitle: t('language.phoneSub', {
        language: t(phone === 'fr' ? 'language.inFrench' : 'language.inEnglish'),
      }),
    },
    { value: 'en', title: t('language.english'), subtitle: t('language.englishSub') },
    { value: 'fr', title: t('language.french'), subtitle: t('language.frenchSub') },
  ];

  function pick(next: LanguageChoice) {
    if (!session || next === choice) return;
    updateMyLanguage(session.user.uid, next === 'phone' ? null : next);
  }

  return (
    <Screen backdrop={<WashBackdrop color={colors.mintWash} />}>
      <NavHeader
        title={t('language.title')}
        left={{ label: t('components.tabProfile'), onPress: () => goBack() }}
      />

      <Rise order={0}>
        <Card tone="green" style={[styles.hero, !large && styles.heroRow]}>
          <HeroGradient />
          <View style={styles.heroIcon} importantForAccessibility="no-hide-descendants">
            <Languages size={sizes.icon} color={colors.ink} strokeWidth={sizes.iconStroke} />
          </View>
          <View style={styles.flex}>
            <AppText variant="label" color="onGreenMuted">
              {t('language.heroLabel')}
            </AppText>
            <AppText variant="h1" color="white">
              {name(language)}
            </AppText>
            <AppText variant="caption" color="onGreenMuted">
              {choice === 'phone' ? t('language.followsPhone') : t('language.yourPick')}
            </AppText>
          </View>
        </Card>
      </Rise>

      <Rise order={1}>
        <View style={styles.section}>
          <AppText variant="h2" accessibilityRole="header">
            {t('language.choose')}
          </AppText>
          <Card flush>
            <View accessibilityRole="radiogroup" accessibilityLabel={t('language.title')}>
              {choices.map((option, index) => {
                const selected = option.value === choice;
                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="radio"
                    accessibilityLabel={`${option.title}. ${option.subtitle}`}
                    accessibilityState={{ checked: selected }}
                    onPress={() => pick(option.value)}
                    style={({ pressed }) => [
                      styles.row,
                      index > 0 && styles.divider,
                      selected && styles.selected,
                      pressed && styles.pressed,
                    ]}
                  >
                    {large ? null : <Badge value={option.value} />}
                    <View style={styles.flex}>
                      <AppText variant="bodyStrong">{option.title}</AppText>
                      <AppText variant="caption" color="inkMuted">
                        {option.subtitle}
                      </AppText>
                    </View>
                    <View style={[styles.radio, selected && styles.radioOn]}>
                      {selected ? <Check size={16} color={colors.white} strokeWidth={3} /> : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </Card>
        </View>
      </Rise>

      <Rise order={2}>
        <Card tone="mint" style={styles.note}>
          <DollarSign
            size={sizes.iconSmall}
            color={colors.evergreen}
            strokeWidth={sizes.iconStroke}
          />
          <AppText variant="caption" color="inkMuted" style={styles.flex}>
            {t('language.note')}
          </AppText>
        </Card>
      </Rise>
    </Screen>
  );
}

/** A round badge: the phone for "Same as my phone", else the language's two letters. */
function Badge({ value }: { value: LanguageChoice }) {
  const tint =
    value === 'phone'
      ? categoryColors.teal
      : value === 'en'
        ? categoryColors.blue
        : categoryColors.purple;
  return (
    <View
      style={[styles.badge, { backgroundColor: tint.bg }]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {value === 'phone' ? (
        <Smartphone size={sizes.iconSmall} color={tint.fg} strokeWidth={sizes.iconStroke} />
      ) : (
        <AppText variant="label" style={{ color: tint.fg }}>
          {value.toUpperCase()}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  hero: { gap: space.md },
  heroRow: { flexDirection: 'row', alignItems: 'center' },
  heroIcon: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    backgroundColor: colors.harvest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: { gap: space.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 64,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
  selected: { backgroundColor: colors.mintWash },
  pressed: { opacity: 0.7 },
  badge: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radio: {
    width: 26,
    height: 26,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { backgroundColor: colors.evergreen, borderColor: colors.evergreen },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
});
