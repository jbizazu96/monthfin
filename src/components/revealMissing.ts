import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type ComponentRef,
  type RefObject,
} from 'react';
import type { View } from 'react-native';

/** A field's outer View, measured to scroll to it. */
export type RevealView = ComponentRef<typeof View>;

/**
 * Save, Continue or Calculate with something missing brings it into view (Josue's rule, every
 * page): each field that can be outlined in red registers here, and the page's Screen scrolls to
 * the highest one that is missing when it isn't already on screen. It asks when a field turns
 * red, and again each time a main button is tapped (a second tap after scrolling away).
 */
export interface RevealTarget {
  ref: RefObject<RevealView | null>;
  missing: () => boolean;
}

export interface RevealApi {
  register: (target: RevealTarget) => () => void;
  /** Look a moment later (after the tap has set the errors) and scroll to the first missing. */
  request: () => void;
  /** Scroll so the box being typed in isn't hidden by the keyboard (or a floating footer). */
  revealFocused: () => void;
}

export const RevealContext = createContext<RevealApi | null>(null);

/** For a main button: ask the page to show what's missing after it was tapped. */
export function useRevealRequest(): () => void {
  const api = useContext(RevealContext);
  return api?.request ?? noop;
}

const noop = () => undefined;

/**
 * For a text box: call when it gets focus, so the page scrolls it above the phone's keyboard
 * (Josue's rule, every page). The page also does it each time the keyboard opens.
 */
export function useRevealOnFocus(): () => void {
  const api = useContext(RevealContext);
  return api?.revealFocused ?? noop;
}

/**
 * For a field that can be outlined in red: put the returned ref on its outer View. While
 * `missing` is true the page can scroll to it; turning true asks the page to look.
 */
export function useRevealWhenMissing(missing: boolean): RefObject<RevealView | null> {
  const api = useContext(RevealContext);
  const ref = useRef<RevealView | null>(null);
  const missingRef = useRef(missing);

  useEffect(() => {
    if (!api) return;
    return api.register({ ref, missing: () => missingRef.current });
  }, [api]);

  useEffect(() => {
    missingRef.current = missing;
    if (missing) api?.request();
  }, [missing, api]);

  return ref;
}

/**
 * Where to scroll, or null when the field is already in view: the field's top a little below
 * the top of the page, when it sits above what's shown or runs under the bottom (a floating
 * footer counts as covered).
 */
export function revealOffset(
  field: { y: number; height: number },
  view: { scrollY: number; height: number; coveredBottom: number },
  margin: number,
): number | null {
  const top = view.scrollY;
  const bottom = view.scrollY + view.height - view.coveredBottom;
  if (field.y >= top + margin / 2 && field.y + field.height <= bottom) return null;
  return Math.max(0, field.y - margin);
}

/**
 * Inside a sheet (a Modal over the page): its fields don't make the page under it scroll.
 * The sheet's own boxes still turn red as usual.
 */
export const NoRevealProvider = RevealContext.Provider;
