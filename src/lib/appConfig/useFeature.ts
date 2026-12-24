import type { FeatureKey } from './logic';
import { useAppConfig } from './useAppConfig';

/**
 * False when the admin dashboard turned this part of the app off for everyone. On while the
 * settings load and without a connection, so nothing flickers away by mistake.
 */
export function useFeature(key: FeatureKey): boolean {
  return !useAppConfig()?.off.includes(key);
}

/** False while Coach is resting (admin dashboard): its cards and chips hide. */
export function useCoachOn(): boolean {
  return useAppConfig()?.coach.on !== false;
}
