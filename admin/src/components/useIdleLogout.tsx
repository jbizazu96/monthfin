import { signOut } from 'firebase/auth';
import { useEffect, useRef, useState } from 'react';

import { auth } from '../firebase';
import {
  IDLE_MS,
  IDLE_REASON,
  IDLE_WARNING_MS,
  lastActive,
  markActive,
  setLogoutReason,
} from '../session';
import { Icon } from './icons';

const EVENTS = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'wheel', 'touchstart'] as const;

/**
 * Logs the admin out after 30 minutes without a click, key or scroll in any dashboard tab,
 * with a "Still there?" card in the last minute. Returns that card (or nothing).
 */
export function useIdleLogout() {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const lastMark = useRef(0);

  useEffect(() => {
    // Writing on every mouse move would be wasteful: once every 15 seconds is plenty.
    function active() {
      const now = Date.now();
      if (now - lastMark.current < 15_000) return;
      lastMark.current = now;
      markActive(now);
    }
    markActive();
    for (const name of EVENTS) window.addEventListener(name, active, { passive: true });
    const timer = window.setInterval(() => {
      const left = IDLE_MS - (Date.now() - lastActive());
      if (left <= 0) {
        setLogoutReason(IDLE_REASON);
        void signOut(auth);
      } else {
        setSecondsLeft(left <= IDLE_WARNING_MS ? Math.ceil(left / 1000) : null);
      }
    }, 1000);
    return () => {
      for (const name of EVENTS) window.removeEventListener(name, active);
      window.clearInterval(timer);
    };
  }, []);

  function stay() {
    lastMark.current = Date.now();
    markActive();
    setSecondsLeft(null);
  }

  return secondsLeft === null ? null : (
    <div className="toast info idle-warning" role="alertdialog" aria-live="assertive">
      <Icon name="clock" size={20} />
      <span>Still there? For safety, you’ll be logged out in {secondsLeft} s.</span>
      <button type="button" className="btn primary small" onClick={stay}>
        Stay logged in
      </button>
    </div>
  );
}
