import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Card } from '@/components';
import { HeroGradient } from '@/features/home/HeroGradient';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { colors, radius, sizes, space } from '@/theme';

/**
 * The green card that opens each onboarding page (Josue's request): a harvest round icon,
 * the page title and a line about it. With large text the icon goes above the words.
 */
export function OnboardingHero({
  icon: Icon,
  label,
  title,
  intro,
  children,
}: {
  icon: LucideIcon;
  /** A small line above the title, e.g. "You're all set". */
  label?: string;
  title: string;
  intro?: string;
  children?: ReactNode;
}) {
  const large = useLargeText();
  return (
    <Card tone="green" style={styles.hero}>
      <HeroGradient />
      <View style={[styles.top, !large && styles.row]}>
        <View style={styles.icon} importantForAccessibility="no-hide-descendants">
          <Icon size={sizes.icon} color={colors.ink} strokeWidth={sizes.iconStroke} />
        </View>
        <View style={styles.flex}>
          {label ? (
            <AppText variant="label" color="harvest" style={styles.label}>
              {label}
            </AppText>
          ) : null}
          <AppText variant="h1" color="white" accessibilityRole="header">
            {title}
          </AppText>
        </View>
      </View>
      {intro ? <AppText color="onGreenMuted">{intro}</AppText> : null}
      {children}
    </Card>
  );
}

const styles = StyleSheet.create({
  hero: { gap: space.md },
  top: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1, gap: 2 },
  label: { textTransform: 'uppercase', letterSpacing: 0.6 },
  icon: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    backgroundColor: colors.harvest,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
