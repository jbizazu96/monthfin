import { CalendarCheck, CreditCard, Flame, PiggyBank, Star, Trophy } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { colors, sizes, space } from '@/theme';

import type { Win, WinIcon } from './logic';
import { t } from '@/lib/i18n';

const ICONS: Record<WinIcon, typeof Flame> = {
  flame: Flame,
  calendar: CalendarCheck,
  card: CreditCard,
  trophy: Trophy,
  piggy: PiggyBank,
  star: Star,
};

const BACKGROUNDS: Record<WinIcon, string> = {
  flame: colors.amberWash,
  calendar: colors.mintWash,
  card: colors.mintWash,
  trophy: colors.amberWash,
  piggy: colors.mintWash,
  star: colors.mintWash,
};

/**
 * A badge: icon in a soft circle, title under it. Locked ones are greyed out. `date`: when it
 * was earned (short), shown under the title.
 */
export function WinTile({ win, locked, date }: { win: Win; locked?: boolean; date?: string }) {
  const large = useLargeText();
  return (
    <View
      style={[styles.tile, large && styles.tileLarge]}
      accessible
      accessibilityLabel={`${win.title}${locked ? t('wins.notWonYet') : ''}. ${win.body}${date ? `. ${date}` : ''}`}
    >
      <WinIconCircle icon={win.icon} locked={locked} />
      <AppText
        variant="small"
        align="center"
        color={locked ? 'inkMuted' : 'ink'}
        numberOfLines={large ? undefined : 2}
      >
        {win.title}
      </AppText>
      {date ? (
        <AppText variant="small" align="center" color="inkMuted">
          {date}
        </AppText>
      ) : null}
    </View>
  );
}

/** The badge's icon in its soft circle (grey while not won yet). Decorative. */
export function WinIconCircle({
  icon,
  locked,
  small,
}: {
  icon: WinIcon;
  locked?: boolean;
  small?: boolean;
}) {
  const Icon = ICONS[icon];
  return (
    <View
      style={[
        styles.icon,
        small && styles.iconSmall,
        { backgroundColor: locked ? colors.track : BACKGROUNDS[icon] },
      ]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Icon
        size={small ? sizes.iconSmall : sizes.icon}
        color={
          locked
            ? colors.inkMuted
            : icon === 'flame' || icon === 'trophy'
              ? colors.amberInk
              : colors.evergreen
        }
        strokeWidth={sizes.iconStroke}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { width: 76, alignItems: 'center', gap: space.xs },
  tileLarge: { width: 128 },
  icon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconSmall: { width: 40, height: 40, borderRadius: 20 },
});
