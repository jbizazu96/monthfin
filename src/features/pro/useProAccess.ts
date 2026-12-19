import { useOwnSubscription } from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import { proAccess, type ProAccess } from '@/lib/plans';
import { useHousehold } from '@/lib/session';

/**
 * Whether the signed-in person has MonthFin Pro: their own plan (subscriptions/{uid}) or their
 * household owner's Couple plan (households/{hid}.couple). Undefined while loading.
 */
export function useProAccess(): ProAccess | undefined {
  const session = useHousehold();
  const uid = session?.user.uid ?? '';
  const own = useOwnSubscription(uid);
  const today = useToday();
  if (!session || own === undefined) return undefined;
  return proAccess({ uid, own, couple: session.household.couple, today });
}
