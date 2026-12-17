import { useWindowDimensions } from 'react-native';

/** The phone's text size from which rows stack (amount under the name) instead of squeezing. */
export const LARGE_TEXT_SCALE = 1.3;

/**
 * True when the person chose large text in the phone's settings (Dynamic Type on iPhone,
 * Font size on Android). Layouts use it to stack side-by-side parts so nothing is cut off.
 */
export function useLargeText(): boolean {
  return useWindowDimensions().fontScale >= LARGE_TEXT_SCALE;
}
