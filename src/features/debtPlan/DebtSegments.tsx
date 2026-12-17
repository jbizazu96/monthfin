import { StyleSheet, View } from 'react-native';

import { colors, radius } from '@/theme';

import type { Segment } from './logic';

/**
 * One small bar per debt, sized by what it started at; the paid part fills in harvest.
 * `onGreen` uses the darker track for green cards.
 */
export function DebtSegments({
  segments,
  onGreen,
  label,
}: {
  segments: Segment[];
  onGreen?: boolean;
  label: string;
}) {
  return (
    <View style={styles.row} accessible accessibilityLabel={label}>
      {segments.map((s) => (
        <View
          key={s.id}
          style={[styles.track, onGreen && styles.trackOnGreen, { flexGrow: s.weight }]}
        >
          <View style={[styles.fill, { width: `${Math.round(s.filled * 100)}%` }]} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 4 },
  track: {
    flexBasis: 0,
    minWidth: 10,
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.track,
    overflow: 'hidden',
  },
  trackOnGreen: { backgroundColor: colors.evergreen700 },
  fill: { height: '100%', backgroundColor: colors.harvest, borderRadius: radius.pill },
});
