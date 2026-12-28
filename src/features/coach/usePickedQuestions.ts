import { useState } from 'react';

import { pickQuestions } from '@/lib/coach';

/**
 * `count` questions picked at random from `pool`, kept while the pool stays the same (so they
 * don't change under the finger), picked again when it changes or `turn` moves (a new visit).
 */
export function usePickedQuestions(
  pool: string[],
  count: number,
  { keepFirst = false, turn }: { keepFirst?: boolean; turn?: string | number } = {},
): string[] {
  const key = JSON.stringify([pool, count, keepFirst, turn ?? null]);
  const [state, setState] = useState(() => ({
    key,
    picked: pickQuestions(pool, count, { keepFirst }),
  }));
  if (state.key !== key) {
    // A new pool or visit: pick again (state adjusted while rendering, not in an effect).
    const next = { key, picked: pickQuestions(pool, count, { keepFirst }) };
    setState(next);
    return next.picked;
  }
  return state.picked;
}
