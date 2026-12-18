import { useState } from 'react';

/** Lists show this many items at first, and this many more with each "View more" (Josue's rule). */
export const PAGE_SIZE = 10;

export interface Paged<T> {
  /** The items to show now. */
  shown: T[];
  /** How many are still hidden (0 when everything is shown). */
  hidden: number;
  /** Show the next page. */
  showMore: () => void;
}

/** The first `pageSize` items for `count` pages; pure, for tests. */
export function pageOf<T>(items: T[], pages: number, pageSize = PAGE_SIZE): Paged<T>['shown'] {
  return items.slice(0, pages * pageSize);
}

/**
 * Show a long list 10 at a time, with "View more" for the next 10. `resetKey` starts over at
 * the first page when it changes (for example, the month shown).
 */
export function usePaged<T>(items: T[], resetKey = '', pageSize = PAGE_SIZE): Paged<T> {
  const [state, setState] = useState({ key: resetKey, pages: 1 });
  const pages = state.key === resetKey ? state.pages : 1;
  const shown = pageOf(items, pages, pageSize);
  return {
    shown,
    hidden: items.length - shown.length,
    showMore: () => setState({ key: resetKey, pages: pages + 1 }),
  };
}
