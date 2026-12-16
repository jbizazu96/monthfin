import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { toDateKey } from '@/lib/money';
import type { DateKey } from '@/types';

/** Today's date ('YYYY-MM-DD', local time), refreshed whenever the app comes back to the front. */
export function useToday(): DateKey {
  const [today, setToday] = useState(() => toDateKey(new Date()));
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setToday(toDateKey(new Date()));
    });
    return () => subscription.remove();
  }, []);
  return today;
}
