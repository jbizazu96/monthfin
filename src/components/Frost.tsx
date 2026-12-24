import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '@/theme';

/**
 * A frosted layer behind a bar that floats over a page (Coach's title): a nearly solid linen,
 * the same on both phones (Josue's choice: iPhone like Android, not Apple's glass), so what
 * scrolls under it shows faintly but can't be read. Drawn to fill its parent, behind the bar's
 * content.
 */
export function Frost({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.frost, style]} />;
}

const styles = StyleSheet.create({
  frost: { backgroundColor: colors.linenFrost },
});
