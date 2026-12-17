import { Image } from 'react-native';

export interface LogoProps {
  size?: number;
}

/**
 * The MonthFin logo: a cream "M" with two harvest bars on green, in a rounded square.
 * The same picture as the app icon (assets/images/logo.png, made from design/logo.png).
 */
export function Logo({ size = 64 }: LogoProps) {
  return (
    <Image
      source={require('../../assets/images/logo.png')}
      // Corners match the icon's rounded square at any size.
      style={{ width: size, height: size, borderRadius: size * 0.25 }}
      accessibilityRole="image"
      accessibilityLabel="MonthFin"
    />
  );
}
