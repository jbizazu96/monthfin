// MonthFin Pro in the stores: product ids, keys and prices (pure, tested). The same product ids
// are in functions/src/plans.ts, App Store Connect, the Play Console and RevenueCat.
import type { Billing, ProPlanId, StorePrice } from '@/lib/plans';

/** RevenueCat's entitlement that every MonthFin Pro product unlocks. */
export const ENTITLEMENT_ID = 'monthfin_pro';

/** RevenueCat's public SDK keys (meant to ship in the app). Android: once Google Play is set up. */
export const REVENUECAT_KEYS: { ios: string | null; android: string | null } = {
  ios: 'appl_tiVzxETnCPtoFXWUoDeKcAyjUyT',
  android: null,
};

export const PRODUCT_IDS: Record<`${ProPlanId}-${Billing}`, string> = {
  'single-monthly': 'monthfin_pro_single_monthly',
  'single-yearly': 'monthfin_pro_single_yearly',
  'couple-monthly': 'monthfin_pro_couple_monthly',
  'couple-yearly': 'monthfin_pro_couple_yearly',
};

/** Prices from the store, by plan and billing ("couple-yearly"). Empty: use our own. */
export type StorePrices = Partial<Record<`${ProPlanId}-${Billing}`, StorePrice>>;

/** The plan and billing a store product id stands for, or null for anything else. */
export function planForProduct(productId: string): { plan: ProPlanId; billing: Billing } | null {
  for (const [key, id] of Object.entries(PRODUCT_IDS)) {
    // Google adds ":base-plan" after the subscription id.
    if (productId === id || productId.startsWith(`${id}:`)) {
      const [plan, billing] = key.split('-') as [ProPlanId, Billing];
      return { plan, billing };
    }
  }
  return null;
}

/** The parts of a RevenueCat product the plans sheet needs. */
export interface StoreProductInfo {
  identifier: string;
  price: number;
  priceString: string;
}

/** The store's prices, from the products in RevenueCat's offering. */
export function pricesFromProducts(products: StoreProductInfo[]): StorePrices {
  const prices: StorePrices = {};
  for (const product of products) {
    const found = planForProduct(product.identifier);
    if (!found || !Number.isFinite(product.price)) continue;
    prices[`${found.plan}-${found.billing}`] = {
      cents: Math.round(product.price * 100),
      text: product.priceString,
    };
  }
  return prices;
}
