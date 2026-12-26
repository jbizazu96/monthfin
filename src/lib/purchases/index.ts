// Buying MonthFin Pro through RevenueCat (react-native-purchases). Every screen buys and restores
// through here. The package is loaded only when needed, so tests and builds without it still run;
// on a phone with no RevenueCat key yet (Android until Google Play) each call says 'coming-soon'.
// Who has Pro is decided on the server (the revenueCatWebhook function writes subscriptions/{uid}),
// never here.
import { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';
import type PurchasesType from 'react-native-purchases';

import { showNotice } from '@/lib/dialog';
import { t } from '@/lib/i18n';
import type { Billing, ProPlanId } from '@/lib/plans';

import { markJustBought } from '@/lib/paywall';

import {
  hasOurEntitlement,
  planForProduct,
  PRODUCT_IDS,
  pricesFromProducts,
  REVENUECAT_KEYS,
  storeHasTrial,
  type StorePrices,
} from './logic';

export type { StorePrices } from './logic';

export type BuyResult = 'coming-soon' | 'bought' | 'cancelled' | 'failed';
export type RestoreResult = 'coming-soon' | 'restored' | 'nothing' | 'failed';

type Purchases = typeof PurchasesType;

/** Whether this phone can buy a plan (its store is set up in RevenueCat). */
export function storeReady(): boolean {
  return !!storeKey();
}

/** This phone's RevenueCat key, or null when this store isn't set up yet. */
function storeKey(): string | null {
  if (Platform.OS === 'ios') return REVENUECAT_KEYS.ios;
  if (Platform.OS === 'android') return REVENUECAT_KEYS.android;
  return null;
}

let loaded: Purchases | null | undefined;
function loadPurchases(): Purchases | null {
  if (loaded !== undefined) return loaded;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    loaded = (require('react-native-purchases') as { default: Purchases }).default;
  } catch {
    loaded = null;
  }
  return loaded;
}

/** The account RevenueCat is set up for (the Firebase uid), so purchases follow the account. */
let configuredFor: string | null = null;
let configured = false;

/**
 * Signs RevenueCat in as this person (their MonthFin account), or out (null). Called by
 * PurchasesSync whenever the signed-in account changes.
 */
export async function setPurchasesUser(uid: string | null): Promise<void> {
  const key = storeKey();
  const Purchases = key ? loadPurchases() : null;
  if (!key || !Purchases) return;
  try {
    if (!configured) {
      if (!uid) return;
      Purchases.configure({ apiKey: key, appUserID: uid });
      configured = true;
      configuredFor = uid;
      return;
    }
    if (uid && uid !== configuredFor) {
      await Purchases.logIn(uid);
      configuredFor = uid;
    } else if (!uid && configuredFor) {
      configuredFor = null;
      await Purchases.logOut();
    }
  } catch {
    // RevenueCat tries again on the next change; buying says "something went wrong" meanwhile.
  }
}

/** RevenueCat, ready for the signed-in person, or null (no store on this phone, or not signed in). */
function ready(): Purchases | null {
  if (!storeKey() || !configured || !configuredFor) return null;
  return loadPurchases();
}

function cancelledByPerson(error: unknown): boolean {
  return (
    !!error &&
    typeof error === 'object' &&
    (error as { userCancelled?: unknown }).userCancelled === true
  );
}

/** Buy a plan through the App Store or Google Play. */
export async function buyPlan(plan: ProPlanId, billing: Billing): Promise<BuyResult> {
  if (!storeKey()) return 'coming-soon';
  const Purchases = ready();
  if (!Purchases) return 'failed';
  const productId = PRODUCT_IDS[`${plan}-${billing}`];
  try {
    const offerings = await Purchases.getOfferings();
    const packages = [
      ...(offerings.current?.availablePackages ?? []),
      ...Object.values(offerings.all).flatMap((offering) => offering.availablePackages),
    ];
    const pack = packages.find((p) => p.product.identifier === productId);
    if (!pack) return 'failed';
    const { customerInfo } = await Purchases.purchasePackage(pack);
    if (!hasOurEntitlement(customerInfo.entitlements.active)) return 'failed';
    // The server's copy (subscriptions/{uid}) follows within seconds; open things meanwhile.
    markJustBought(plan);
    return 'bought';
  } catch (error) {
    return cancelledByPerson(error) ? 'cancelled' : 'failed';
  }
}

/** "Restore purchase": find a subscription bought earlier with this store account. */
export async function restorePurchases(): Promise<RestoreResult> {
  if (!storeKey()) return 'coming-soon';
  const Purchases = ready();
  if (!Purchases) return 'failed';
  try {
    const info = await Purchases.restorePurchases();
    if (!hasOurEntitlement(info.entitlements.active)) return 'nothing';
    const found = info.activeSubscriptions.map(planForProduct).find((p) => p !== null);
    markJustBought(found?.plan ?? 'basic');
    return 'restored';
  } catch {
    return 'failed';
  }
}

/** The store's prices in the person's currency (Apple and Google require showing these). */
export function useStorePrices(): StorePrices {
  return useStoreOffer().prices;
}

/**
 * The store's prices and whether this store account still gets the free trial (Apple gives it
 * once per account across the plans). `trial` is null until the store answers (or with no
 * store): screens then say "2-week free trial", since that's what a new account gets.
 */
export function useStoreOffer(): { prices: StorePrices; trial: boolean | null } {
  const [offer, setOffer] = useState<{ prices: StorePrices; trial: boolean | null }>({
    prices: {},
    trial: null,
  });
  useEffect(() => {
    const Purchases = ready();
    if (!Purchases) return;
    let live = true;
    Purchases.getOfferings()
      .then(async (offerings) => {
        const products = Object.values(offerings.all).flatMap((offering) =>
          offering.availablePackages.map((p) => p.product),
        );
        let trial = storeHasTrial(products);
        if (trial) {
          // Apple only: has this store account already used the trial? (2 = eligible)
          const ids = products.map((p) => p.identifier);
          const eligibility = await Purchases.checkTrialOrIntroductoryPriceEligibility(ids).catch(
            () => null,
          );
          if (eligibility) {
            trial = Object.values(eligibility).some((e) => e.status === 2);
          }
        }
        if (live) setOffer({ prices: pricesFromProducts(products), trial });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return offer;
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
      title: t('notify.storeFailed'),
      message: Platform.OS === 'ios' ? t('notify.storeIos') : t('notify.storeAndroid'),
    }),
  );
}
