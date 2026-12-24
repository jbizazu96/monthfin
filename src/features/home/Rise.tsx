import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';

/** Time between one section and the next, in milliseconds. */
const STEP = 70;

/**
 * A Home section that slides up into place when Home opens, one after another (`order`).
 * Reduce motion shows everything at once.
 */
export function Rise({
  order,
  children,
  style,
}: {
  order: number;
  children: ReactNode;
  /** For a group of several parts, e.g. `{ gap }`. */
  style?: StyleProp<ViewStyle>;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <Animated.View
      style={style}
      entering={reduceMotion ? undefined : FadeInDown.delay(order * STEP).duration(380)}
    >
      {children}
    </Animated.View>
  );
}
