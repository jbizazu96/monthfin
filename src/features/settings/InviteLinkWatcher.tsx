import { router } from 'expo-router';
import { useEffect } from 'react';

import { showNotice } from '@/lib/dialog';
import { t } from '@/lib/i18n';
import { clearPendingInvite, usePendingInvite } from '@/lib/pendingInvite';
import type { SessionStatus } from '@/lib/session';

/**
 * Opens the right page for a monthfin.app/join/<code> link (build 16), now or once the person
 * gets there: signed out, "Joining with a code" (which shows the code, then Create account or
 * Log in); with an account and no household, the Join page with the code typed in. Someone
 * already in a budget is told so, and the code is dropped.
 */
export function InviteLinkWatcher({ status }: { status: SessionStatus }) {
  const code = usePendingInvite();
  useEffect(() => {
    if (!code) return;
    if (status === 'ready') {
      clearPendingInvite();
      showNotice({ title: t('join.linkInTitle'), message: t('join.linkInBody') });
      return;
    }
    if (status !== 'signedOut' && status !== 'needsHousehold') return;
    // After the pages for this status are in place.
    const timer = setTimeout(() => router.push('/join'), 400);
    return () => clearTimeout(timer);
  }, [code, status]);
  return null;
}
