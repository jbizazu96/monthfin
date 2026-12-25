import { useEffect, useRef, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import type { TourTarget } from './logic';
import { registerTourTarget, type TourView } from './store';

/** Wraps something the first-open tour lights up (the money card, Plan ahead, the +, a tab). */
export function TourSpot({
  name,
  style,
  children,
}: {
  name: TourTarget;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const ref = useRef<TourView>(null);
  useEffect(() => registerTourTarget(name, ref), [name]);
  return (
    <View ref={ref} collapsable={false} style={style}>
      {children}
    </View>
  );
}
