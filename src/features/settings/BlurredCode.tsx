import { Blur, Canvas, Text, useFont } from 'react-native-skia';
import { StyleSheet, View } from 'react-native';

import { colors } from '@/theme';

// The same font as the real code, drawn by Skia (the graphics engine the charts use) so it
// can be blurred.
const SPACE_GROTESK = require('@expo-google-fonts/space-grotesk/600SemiBold/SpaceGrotesk_600SemiBold.ttf');

const WIDTH = 260;
const HEIGHT = 72;
/** Not a real code: the household is full, so there's nothing to share. */
const PLACEHOLDER = 'X7K2QP';

/** A made-up code, blurred: shows where the code would be when the household is full. */
export function BlurredCode() {
  const font = useFont(SPACE_GROTESK, 52);
  const width = font ? font.measureText(PLACEHOLDER).width : 0;
  return (
    <View
      style={styles.box}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {font ? (
        <Canvas style={styles.box}>
          <Text
            x={(WIDTH - width) / 2}
            y={HEIGHT / 2 + 18}
            text={PLACEHOLDER}
            font={font}
            color={colors.ink}
            opacity={0.55}
          >
            <Blur blur={9} />
          </Text>
        </Canvas>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: WIDTH, height: HEIGHT },
});
