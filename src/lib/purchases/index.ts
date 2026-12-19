// Buying MonthFin Pro. Every screen buys and restores through here, so RevenueCat
// (react-native-purchases, step 8) only replaces the inside of these functions. Until then
// nothing is sold: each call answers 'coming-soon'.
import { Linking, Platform } from 'react-native';

import { showNotice } from '@/lib/dialog';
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

/** Where people change or cancel a subscription: the store's own page (we can't cancel it). */
export const MANAGE_SUBSCRIPTIONS_URL = Platform.select({
  ios: 'https://apps.apple.com/account/subscriptions',
  default: 'https://play.google.com/store/account/subscriptions?package=app.monthfin',
});

/** "Manage subscription": opens the App Store's or Google Play's subscriptions page. */
export function openManageSubscriptions(): void {
  Linking.openURL(MANAGE_SUBSCRIPTIONS_URL).catch(() =>
    showNotice({
      tone: 'warning',
      title: 'Couldn’t open the store',
      message:
        Platform.OS === 'ios'
          ? 'Open Settings, tap your name, then Subscriptions.'
          : 'Open Google Play, tap your profile picture, then Payments and subscriptions.',
    }),
  );
}
