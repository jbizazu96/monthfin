import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { colors } from '@/theme';

/**
 * The soft light inside Home's green money card: a little lighter at the top left, deeper at the
 * bottom right, with a faint warm glow in the corner. Drawn behind the card's content, at the
 * card's measured size (percent sizes come out too small on Android when the card grows).
 */
export function HeroGradient() {
  const [size, setSize] = useState({ width: 0, height: 0 });
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width !== size.width || height !== size.height) setSize({ width, height });
      }}
    >
      {size.width > 0 ? (
        <Svg width={size.width} height={size.height}>
          <Defs>
            <LinearGradient id="heroLight" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={colors.evergreen700} />
              <Stop offset="0.55" stopColor={colors.evergreen} />
              <Stop offset="1" stopColor={colors.evergreenDark} />
            </LinearGradient>
            <RadialGradient id="heroGlow" cx="0.95" cy="0" r="0.7">
              <Stop offset="0" stopColor={colors.harvest} stopOpacity={0.22} />
              <Stop offset="1" stopColor={colors.harvest} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width={size.width} height={size.height} fill="url(#heroLight)" />
          <Rect width={size.width} height={size.height} fill="url(#heroGlow)" />
        </Svg>
      ) : null}
    </View>
  );
}
