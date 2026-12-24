import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius } from '@/theme';

/** overOnGreen: the light red for going over on a green card (overBar is too dark there). */
export type ProgressTone = 'evergreen' | 'harvest' | 'amber' | 'over' | 'overOnGreen';

export interface ProgressBarProps {
  /** 0 to 1. Values outside are clamped. */
  value: number;
  tone?: ProgressTone;
  /** An extra segment after `value` in harvest, e.g. "after this deposit". 0 to 1. */
  preview?: number;
  /** Use on green cards, where the empty track is darker. */
  onGreen?: boolean;
  height?: number;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

const fill: Record<ProgressTone, string> = {
  evergreen: colors.evergreen,
  harvest: colors.harvest,
  amber: colors.amberBar,
  over: colors.overBar,
  overOnGreen: colors.overRed,
};

const clamp = (n: number) => Math.min(1, Math.max(0, n));

export function ProgressBar({
  value,
  tone = 'evergreen',
  preview = 0,
  onGreen,
  height = 8,
  accessibilityLabel,
  style,
}: ProgressBarProps) {
  const main = clamp(value);
  const extra = clamp(main + preview) - main;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(main * 100) }}
      style={[
        styles.track,
        { height, borderRadius: radius.pill },
        onGreen && styles.trackOnGreen,
        style,
      ]}
    >
      <View style={[styles.fill, { width: `${main * 100}%`, backgroundColor: fill[tone] }]} />
      {extra > 0 ? (
        <View
          style={[styles.fill, { width: `${extra * 100}%`, backgroundColor: colors.harvest }]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', backgroundColor: colors.track, overflow: 'hidden' },
  trackOnGreen: { backgroundColor: colors.evergreen700 },
  fill: { height: '100%' },
});
