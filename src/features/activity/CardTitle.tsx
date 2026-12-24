import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, RowIcon, type RowIconTint } from '@/components';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { space } from '@/theme';

/**
 * A card's title on Activity's Calendar and Trends: a round colored icon, the title, an optional
 * note under it and something on the right (a total or a legend), which goes under with large text.
 */
export function CardTitle({
  icon,
  tint,
  title,
  note,
  right,
}: {
  icon: LucideIcon;
  tint: RowIconTint;
  title: string;
  note?: string;
  right?: ReactNode;
}) {
  const large = useLargeText();
  return (
    <View style={[styles.row, large && styles.stacked]}>
      <View style={styles.left}>
        <RowIcon icon={icon} tint={tint} />
        <View style={styles.flex}>
          <AppText variant="h2" accessibilityRole="header">
            {title}
          </AppText>
          {note ? (
            <AppText variant="caption" color="inkMuted">
              {note}
            </AppText>
          ) : null}
        </View>
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  stacked: { flexDirection: 'column', alignItems: 'flex-start' },
  left: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexGrow: 1, flexShrink: 1 },
  flex: { flexShrink: 1, gap: 2 },
});
