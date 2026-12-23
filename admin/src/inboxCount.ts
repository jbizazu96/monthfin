import { useEffect, useState } from 'react';

import { call } from './firebase';

/** How often the side menu asks for the number of new messages. */
const EVERY_MS = 2 * 60 * 1000;
const EVENT = 'monthfin-admin:inbox-count';

/** The Inbox page tells the side menu the new count each time it loads (after Mark done too). */
export function shareInboxCount(count: number) {
  window.dispatchEvent(new CustomEvent<number>(EVENT, { detail: count }));
}

/**
 * New messages in Inbox, for the badge in the side menu: asked on load, every 2 minutes while
 * the tab is open, and when the tab comes back to the front. Undefined until the first answer.
 */
export function useInboxCount(): number | undefined {
  const [count, setCount] = useState<number>();

  useEffect(() => {
    let alive = true;
    const ask = () => {
      if (document.hidden) return;
      call<{ newCount: number }>('adminInboxCount')
        .then((answer) => alive && setCount(answer.newCount))
        .catch(() => undefined); // The badge just stays as it was.
    };
    const shared = (event: Event) => setCount((event as CustomEvent<number>).detail);
    const visible = () => !document.hidden && ask();

    ask();
    const timer = window.setInterval(ask, EVERY_MS);
    window.addEventListener(EVENT, shared);
    document.addEventListener('visibilitychange', visible);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener(EVENT, shared);
      document.removeEventListener('visibilitychange', visible);
    };
  }, []);

  return count;
}
