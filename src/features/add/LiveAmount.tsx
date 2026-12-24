import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { AppText } from '@/components';
import { formatMoney } from '@/lib/money';
import { colors, radius, sizes, space } from '@/theme';
import type { Cents, EntryType } from '@/types';

interface Props {
  cents: Cents;
  type: EntryType;
  /** Outlined in red: Save was tapped without an amount. */
  missing: boolean;
  /** Changes each time Save is tapped with something missing: the amount gives a small shake. */
  shake: number;
}

/**
 * Quick add's big amount (Josue's request): light grey at $0.00, then each key typed makes it
 * pop a little. Money in (income, a deposit) is green, with a "+" on income. A Save without an
 * amount shakes it. Reduce motion keeps it still.
 */
export function LiveAmount({ cents, type, missing, shake }: Props) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const shift = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion || cents === 0) return;
    scale.value = withSequence(
      withTiming(1.06, { duration: 70 }),
      withSpring(1, { damping: 12, stiffness: 260 }),
    );
    // Only a new amount moves it; the shared values are refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cents, reduceMotion]);

  useEffect(() => {
    if (reduceMotion || shake === 0) return;
    shift.value = withSequence(
      withTiming(-10, { duration: 50 }),
      withTiming(10, { duration: 60 }),
      withTiming(-6, { duration: 60 }),
      withTiming(6, { duration: 60 }),
      withTiming(0, { duration: 50 }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shake, reduceMotion]);

  const motion = useAnimatedStyle(() => ({
    transform: [{ translateX: shift.value }, { scale: scale.value }],
  }));

  const moneyIn = type === 'income' || type === 'savings_deposit';
  const color = cents === 0 ? 'inkMuted' : moneyIn ? 'evergreen' : 'ink';
  const text = `${type === 'income' && cents > 0 ? '+' : ''}${formatMoney(cents)}`;
  return (
    <Animated.View style={[styles.wrap, motion]}>
      <AppText
        variant="display"
        align="center"
        color={color}
        style={[styles.amount, missing && styles.missing]}
        accessibilityLiveRegion="polite"
        adjustsFontSizeToFit
        numberOfLines={1}
      >
        {text}
      </AppText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexShrink: 0, alignItems: 'center' },
  // Never shrinks: the typed amount must always be visible.
  amount: { fontSize: 52, lineHeight: 60, marginVertical: space.xs },
  missing: {
    borderWidth: sizes.errorBorder,
    borderColor: colors.overBar,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
  },
});
