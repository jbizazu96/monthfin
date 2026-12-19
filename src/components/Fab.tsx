import { Plus } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';

import { useT } from '@/lib/i18n';
import { colors, sizes } from '@/theme';

export interface FabProps {
  onPress: () => void;
}

/** The floating + button: 60x60, radius 20, evergreen, bottom-right above the tab bar. */
export function Fab({ onPress }: FabProps) {
  const t = useT();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('components.addEntry')}
      accessibilityHint={t('components.addEntryHint')}
      onPress={onPress}
      style={({ pressed }) => [styles.fab, pressed && styles.pressed]}
    >
      <Plus size={28} color={colors.white} strokeWidth={sizes.iconStroke} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    width: sizes.fab,
    height: sizes.fab,
    borderRadius: sizes.fabRadius,
    backgroundColor: colors.evergreen,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.black,
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  pressed: { backgroundColor: colors.evergreenDark },
});
