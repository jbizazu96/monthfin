import {
  Car,
  Hammer,
  House,
  PiggyBank,
  Plane,
  ShoppingBag,
  Sofa,
  TrendingDown,
  type LucideIcon,
} from 'lucide-react-native';

import { colors, sizes } from '@/theme';
import type { Goal, PurchaseKind } from '@/types';

/** What a Big purchase goal is for. */
const PURCHASE_ICONS: Record<PurchaseKind, LucideIcon> = {
  car: Car,
  home: House,
  home_repair: Hammer,
  trip: Plane,
  furniture: Sofa,
  other: ShoppingBag,
};

/**
 * The icon in a goal's ring (Home, Goals): what a Big purchase goal is for, a piggy bank, or a
 * debt going down.
 */
export function GoalIcon({
  goal,
  size = sizes.iconSmall,
}: {
  goal: Pick<Goal, 'type' | 'purchase'>;
  size?: number;
}) {
  const props = { size, color: colors.evergreen, strokeWidth: sizes.iconStroke };
  if (goal.type === 'pay_off') return <TrendingDown {...props} />;
  if (!goal.purchase) return <PiggyBank {...props} />;
  const Icon = PURCHASE_ICONS[goal.purchase.kind];
  return <Icon {...props} />;
}
