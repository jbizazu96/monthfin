// Buying MonthFin Pro. Every screen buys and restores through here, so RevenueCat
// (react-native-purchases, step 8) only replaces the inside of these functions. Until then
// nothing is sold: each call answers 'coming-soon'.
import { SUBSCRIPTIONS_LIVE, type Billing, type ProPlanId, type StorePrice } from '@/lib/plans';

export type BuyResult = 'coming-soon' | 'bought' | 'cancelled' | 'failed';
export type RestoreResult = 'coming-soon' | 'restored' | 'nothing' | 'failed';

/** Prices from the store, by plan and billing ("couple-yearly"). Empty: use our own. */
export type StorePrices = Partial<Record<`${ProPlanId}-${Billing}`, StorePrice>>;

/** Buy a plan through the App Store or Google Play. */
export async function buyPlan(_plan: ProPlanId, _billing: Billing): Promise<BuyResult> {
  if (!SUBSCRIPTIONS_LIVE) return 'coming-soon';
  return 'coming-soon';
}

/** "Restore purchase": find a subscription bought earlier with this store account. */
export async function restorePurchases(): Promise<RestoreResult> {
  if (!SUBSCRIPTIONS_LIVE) return 'coming-soon';
  return 'coming-soon';
}

/** The store's prices in the person's currency (Apple and Google require showing these). */
export function useStorePrices(): StorePrices {
  return {};
}
