import { Mountain, Snowflake, type LucideIcon } from 'lucide-react-native';

import type { DebtStrategy } from '@/types';

/** The two plans' icons: a snowball grows from small wins, an avalanche starts at the top. */
export const PLAN_ICONS: Record<DebtStrategy, LucideIcon> = {
  snowball: Snowflake,
  avalanche: Mountain,
};
