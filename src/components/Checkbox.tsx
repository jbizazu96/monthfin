import { Check } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { colors, space } from '@/theme';

export interface CheckboxProps {
  checked: boolean;
}

/** The visual box only. Put it inside a pressable row that has role "checkbox". */
export function Checkbox({ checked }: CheckboxProps) {
  return (
    <View style={[styles.box, checked && styles.checked]}>
      {checked ? <Check size={16} color={colors.white} strokeWidth={3} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    width: 24,
    height: 24,
    borderRadius: space.xs + 2,
    borderWidth: 1.5,
    borderColor: colors.inkMuted,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
  },
  checked: { backgroundColor: colors.evergreen, borderColor: colors.evergreen },
});
