import type { TextKey } from '@/lib/i18n';

/**
 * The first-open tour (Josue's request): after onboarding, Home dims and lights up one place at
 * a time, so new people see where to log and where things are. Pure rules here; the overlay is
 * TourOverlay.
 */

export type TourStepId =
  'welcome' | 'money' | 'add' | 'planAhead' | 'activity' | 'coach' | 'profile';

/** Where a step points: something on Home, or a place in the tab bar. */
export type TourTarget = 'money' | 'planAhead' | 'add' | 'activity' | 'coach' | 'profile';

export interface TourStep {
  id: TourStepId;
  /** null: a card in the middle, nothing lit up (the welcome). */
  target: TourTarget | null;
  title: TextKey;
  body: TextKey;
}

const ALL: TourStep[] = [
  { id: 'welcome', target: null, title: 'tour.welcomeTitle', body: 'tour.welcomeBody' },
  { id: 'money', target: 'money', title: 'tour.moneyTitle', body: 'tour.moneyBody' },
  { id: 'add', target: 'add', title: 'tour.addTitle', body: 'tour.addBody' },
  { id: 'planAhead', target: 'planAhead', title: 'tour.planTitle', body: 'tour.planBody' },
  { id: 'activity', target: 'activity', title: 'tour.activityTitle', body: 'tour.activityBody' },
  { id: 'coach', target: 'coach', title: 'tour.coachTitle', body: 'tour.coachBody' },
  { id: 'profile', target: 'profile', title: 'tour.profileTitle', body: 'tour.profileBody' },
];

/** The steps, leaving out what isn't on screen (Coach resting, every Plan ahead tile off). */
export function tourSteps(shown: { coach: boolean; planAhead: boolean }): TourStep[] {
  return ALL.filter(
    (step) => (step.id !== 'coach' || shown.coach) && (step.id !== 'planAhead' || shown.planAhead),
  );
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Where the tabs sit in Apple's tab bar, which the app can't measure (taken from the iPhone's
 * own layout): the bar runs from 20 pt in on each side, its four tabs share its width inside
 * 8 pt of padding, and they are centered 18 pt above the home bar. The + floats above the bar
 * (`AppleFab`) and is measured like on Android.
 */
export function appleBarSpot(
  target: 'activity' | 'coach' | 'profile',
  screen: { width: number; height: number; bottomInset: number },
): Rect {
  const side = 20;
  const padding = 8;
  const size = 56;
  const centerY = screen.height - Math.max(screen.bottomInset, 12) - 18;
  const tab = (screen.width - side * 2 - padding * 2) / 4;
  const index = { activity: 1, coach: 2, profile: 3 }[target];
  const centerX = side + padding + tab * (index + 0.5);
  return { x: centerX - size / 2, y: centerY - size / 2, width: size, height: size };
}

/** The tabs in Apple's tab bar (estimated on iPhone, see appleBarSpot). */
export function inAppleBar(target: TourTarget | null): target is 'activity' | 'coach' | 'profile' {
  return target === 'activity' || target === 'coach' || target === 'profile';
}

/** Steps that point at the tab bar or the + (an arrow, no box: Josue's request). */
export function inTabBar(
  target: TourTarget | null,
): target is 'add' | 'activity' | 'coach' | 'profile' {
  return target === 'add' || target === 'activity' || target === 'coach' || target === 'profile';
}

/** The lit-up hole around a target: a little room around it, kept on screen. */
export function spotlight(target: Rect, screen: { width: number; height: number }): Rect {
  const pad = 8;
  const x = Math.max(4, target.x - pad);
  const y = Math.max(4, target.y - pad);
  return {
    x,
    y,
    width: Math.min(screen.width - 4, target.x + target.width + pad) - x,
    height: Math.min(screen.height - 4, target.y + target.height + pad) - y,
  };
}

/** The card goes under a target in the top half of the screen, over one in the bottom half. */
export function cardSide(target: Rect, screenHeight: number): 'below' | 'above' {
  return target.y + target.height / 2 < screenHeight / 2 ? 'below' : 'above';
}
