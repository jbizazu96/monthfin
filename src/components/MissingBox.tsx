import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius, sizes, space } from '@/theme';
import { useRevealWhenMissing } from './revealMissing';

interface Props {
  /** True when the form says this part is missing: a red outline around it. */
  missing: boolean;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * A red outline around a group with no box of its own (choice chips, the big amount), shown
 * when Save or Continue finds it missing, so the eye goes straight to it. The same red as the
 * field boxes' `error` outline. The space stays the same, so nothing jumps.
 */
export function MissingBox({ missing, children, style }: Props) {
  const revealRef = useRevealWhenMissing(!!missing);
  return (
    <View ref={revealRef} style={[styles.box, missing && styles.missing, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: sizes.errorBorder,
    borderColor: colors.transparent,
    borderRadius: radius.md,
    padding: space.xs,
    margin: -(space.xs + sizes.errorBorder),
  },
  missing: { borderColor: colors.overBar },
});
