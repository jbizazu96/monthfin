import { usePathname } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';

import { tourRef } from '@/features/tour/store';
import { space } from '@/theme';

import { Fab } from './Fab';

/** Height of Apple's floating tab bar above the home bar (iOS 26), measured on the simulator. */
export const APPLE_BAR_HEIGHT = 48;

/**
 * iPhone: the + floats at the bottom right just above Apple's tab bar, like Android's
 * (Josue's choice), on every tab but Coach (its question box sits there).
 */
export function AppleFab({ onPress }: { onPress: () => void }) {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  if (pathname.startsWith('/coach')) return null;
  // The phone's own bottom edge, not a page's (which can include the bar).
  const bottomInset = initialWindowMetrics?.insets.bottom ?? insets.bottom;
  return (
    <View
      ref={tourRef('add')}
      collapsable={false}
      pointerEvents="box-none"
      style={[styles.wrap, { bottom: bottomInset + APPLE_BAR_HEIGHT + space.md }]}
    >
      <Fab onPress={onPress} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', right: space.xl },
});
