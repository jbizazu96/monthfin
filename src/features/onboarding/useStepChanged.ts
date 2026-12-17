import { useState } from 'react';

/**
 * Whether an onboarding step has changes that would be lost going back: what's on screen
 * differs both from how the step opened and from what Continue last saved to the draft.
 * (Steps only save on Continue, so after Continue this is false again.)
 */
export function useStepChanged(onScreen: unknown, saved: unknown): boolean {
  const now = JSON.stringify(onScreen);
  const [opened] = useState(now);
  return now !== opened && now !== JSON.stringify(saved);
}
