import { Delete } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { tapHaptic } from '@/lib/haptics';
import { useT } from '@/lib/i18n';
import { pressCentsKey, type CentsKey } from '@/lib/money';
import { colors, radius, sizes, space } from '@/theme';

import { AppText } from './AppText';

export interface AmountPadProps {
  /** Pad text without the $ sign, e.g. "24.50". */
  value: string;
  onChange: (value: string) => void;
  /**
   * The amount shown is a suggestion (a bill's usual amount): the first digit starts a new
   * amount instead of adding to it. Backspace still edits it.
   */
  startFresh?: boolean;
}

const ROWS: CentsKey[][] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['00', '0', 'back'],
];

/**
 * Number pad for entering money, cents first (Josue's request): 1, 2, 3, 4 reads $12.34, so
 * there's no decimal key; "00" sits in its place for whole amounts. The parent shows the amount; this only edits the text.
 * Soft keys (Josue's request): the digits sit on the page, and a light green pill shows under
 * the finger while it presses, with a small tap buzz.
 */
export function AmountPad({ value, onChange, startFresh = false }: AmountPadProps) {
  const t = useT();
  return (
    <View style={styles.pad}>
      {ROWS.map((row) => (
        <View key={row.join('')} style={styles.row}>
          {row.map((key) => (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={
                key === 'back'
                  ? t('components.deleteKey')
                  : key === '00'
                    ? t('components.doubleZeroKey')
                    : key
              }
              onPressIn={tapHaptic}
              onPress={() =>
                onChange(pressCentsKey(startFresh && key !== 'back' ? '' : value, key))
              }
              style={({ pressed }) => [styles.key, pressed && styles.pressed]}
            >
              {key === 'back' ? (
                <Delete size={sizes.icon} color={colors.ink} strokeWidth={sizes.iconStroke} />
              ) : (
                <AppText variant="h1" style={styles.keyText}>
                  {key}
                </AppText>
              )}
            </Pressable>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { gap: space.sm },
  row: { flexDirection: 'row', gap: space.sm },
  key: {
    flex: 1,
    height: sizes.amountKeyHeight,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: { fontSize: 28 },
  pressed: { backgroundColor: colors.mintWash, transform: [{ scale: 0.94 }] },
});
