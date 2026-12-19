import { CalendarCheck, CreditCard, Flame, PiggyBank, Star, Trophy } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { colors, radius, sizes, space } from '@/theme';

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

/** A badge: icon in a soft square, title under it. Locked ones are greyed out. */
export function WinTile({ win, locked }: { win: Win; locked?: boolean }) {
  const Icon = ICONS[win.icon];
  const large = useLargeText();
  return (
    <View
      style={[styles.tile, large && styles.tileLarge]}
      accessible
      accessibilityLabel={`${win.title}${locked ? t('wins.notWonYet') : ''}. ${win.body}`}
    >
      <View
        style={[styles.icon, { backgroundColor: locked ? colors.track : BACKGROUNDS[win.icon] }]}
      >
        <Icon
          size={sizes.icon}
          color={
            locked
              ? colors.inkMuted
              : win.icon === 'flame' || win.icon === 'trophy'
                ? colors.amberInk
                : colors.evergreen
          }
          strokeWidth={sizes.iconStroke}
        />
      </View>
      <AppText
        variant="small"
        align="center"
        color={locked ? 'inkMuted' : 'ink'}
        numberOfLines={large ? undefined : 2}
      >
        {win.title}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { width: 76, alignItems: 'center', gap: space.xs },
  tileLarge: { width: 128 },
  icon: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
