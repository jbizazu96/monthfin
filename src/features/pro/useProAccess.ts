import { useOwnSubscription } from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import { useJustBought } from '@/lib/paywall';
import { proAccess, type ProAccess } from '@/lib/plans';
import { useHousehold } from '@/lib/session';

/**
 * The signed-in person's plan: their own (subscriptions/{uid}) or their household owner's
 * Couple plan (households/{hid}.couple). A purchase on this phone counts at once, before the
 * server's copy arrives. Undefined while loading.
 */
export function useProAccess(): ProAccess | undefined {
  const session = useHousehold();
  const uid = session?.user.uid ?? '';
  const own = useOwnSubscription(uid);
  const today = useToday();
  const bought = useJustBought();
  if (!session || own === undefined) return undefined;
  const current = own && today <= own.expiresOn ? own : null;
  const mine =
    current ??
    (bought
      ? { plan: bought, billing: 'monthly' as const, expiresOn: today, willRenew: true }
      : own);
  return proAccess({ uid, own: mine, couple: session.household.couple, today });
}
