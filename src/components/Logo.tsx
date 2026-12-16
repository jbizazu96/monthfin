import Svg, { Path, Rect } from 'react-native-svg';

import { colors } from '@/theme';

export interface LogoProps {
  size?: number;
  /** 'green' on light screens; 'dark' tile on the green welcome screen. */
  tone?: 'green' | 'dark';
}

/** Rounded square, white calendar outline, harvest line climbing inside. */
export function Logo({ size = 64, tone = 'green' }: LogoProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      accessibilityRole="image"
      accessibilityLabel="MonthFin"
    >
      <Rect
        width={64}
        height={64}
        rx={16}
        fill={tone === 'green' ? colors.evergreen : colors.evergreenDark}
      />
      <Rect
        x={15}
        y={17}
        width={34}
        height={31}
        rx={6}
        stroke={colors.white}
        strokeWidth={4.5}
        fill="none"
      />
      <Path d="M24 12v9M40 12v9" stroke={colors.white} strokeWidth={4.5} strokeLinecap="round" />
      <Path
        d="M22 40l7-7 5 4 8-9"
        stroke={colors.harvest}
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}
