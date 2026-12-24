import { isLiquidGlassAvailable } from 'expo-glass-effect';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

/** iOS 26's Liquid Glass, unless "Reduce Transparency" is on (then plain see-through white). */
export function useGlass(): boolean {
  const available = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    if (!available) return;
    AccessibilityInfo.isReduceTransparencyEnabled().then(setReduce, () => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduce);
    return () => sub.remove();
  }, [available]);
  return available && !reduce;
}
