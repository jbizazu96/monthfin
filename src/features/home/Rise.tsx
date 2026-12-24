import type { ReactNode } from 'react';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';

/** Time between one section and the next, in milliseconds. */
const STEP = 70;

/**
 * A Home section that slides up into place when Home opens, one after another (`order`).
 * Reduce motion shows everything at once.
 */
export function Rise({ order, children }: { order: number; children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeInDown.delay(order * STEP).duration(380)}
    >
      {children}
    </Animated.View>
  );
}
