import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { Money, type MoneyProps } from '@/components/Money';
import { formatMoney } from '@/lib/money';

/** How long the count takes, in milliseconds. */
const DURATION = 500;

/**
 * Money that counts up from $0 when it appears, and glides to a new amount when it changes.
 * Home and Activity give it a new `key` each time the page comes into view, so it counts up
 * again. Screen readers hear the real amount; Reduce motion shows it at once.
 */
export function CountUpMoney({ cents, ...rest }: MoneyProps) {
  const reduceMotion = useReducedMotion();
  const [shown, setShown] = useState(reduceMotion ? cents : 0);
  const current = useRef(shown);

  useEffect(() => {
    if (reduceMotion) {
      current.current = cents;
      return;
    }
    const from = current.current;
    const started = Date.now();
    let frame = 0;
    const step = () => {
      const progress = Math.min(1, (Date.now() - started) / DURATION);
      // Fast at first, gentle at the end.
      const eased = 1 - (1 - progress) ** 3;
      const value = Math.round(from + (cents - from) * eased);
      current.current = value;
      setShown(value);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [cents, reduceMotion]);

  return (
    <Money cents={reduceMotion ? cents : shown} accessibilityLabel={formatMoney(cents)} {...rest} />
  );
}
