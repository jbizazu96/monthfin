import { getDoc, setDoc } from '@react-native-firebase/firestore';
import Constants from 'expo-constants';
import { Linking, Platform } from 'react-native';

import { refs } from '@/lib/firebase/paths';
import { reportWriteError } from '@/lib/firebase/errors';

import { canAskForReview, isReviewMoment } from './logic';

export { canAskForReview, isReviewMoment, REVIEW_EVERY_DAYS } from './logic';

type StoreReview = typeof import('expo-store-review');

/**
 * expo-store-review, loaded only when needed: a phone whose app was built before it was added
 * has no native part, and loading it there would fail. Then this answers null.
 */
async function loadStoreReview(): Promise<StoreReview | null> {
  try {
    return await import('expo-store-review');
  } catch {
    return null;
  }
}

/** The phone's own "Enjoying MonthFin?" rating prompt, if it can show one. */
async function requestSystemReview(): Promise<boolean> {
  const StoreReview = await loadStoreReview();
  try {
    if (!StoreReview || !(await StoreReview.isAvailableAsync())) return false;
    await StoreReview.requestReview();
    return true;
  } catch {
    return false;
  }
}

/**
 * After new wins: if one is a happy moment (goal reached, debt paid off...) and the last request
 * was long enough ago, ask for a rating a moment later (after the "New win" banner). The phone
 * decides whether the prompt really shows. The date is kept in users/{uid}/private/review.
 */
export async function maybeAskForReview(uid: string, winIds: string[], today: string) {
  if (!isReviewMoment(winIds)) return;
  const ref = refs.review(uid);
  const snapshot = await getDoc(ref).catch(() => null);
  const lastAskedOn = snapshot?.data()?.askedOn;
  if (!canAskForReview(typeof lastAskedOn === 'string' ? lastAskedOn : null, today)) return;
  setDoc(ref, { askedOn: today }).catch(reportWriteError('saveReviewAsked'));
  setTimeout(() => void requestSystemReview(), 2500);
}

/** The store page where people write a review, once MonthFin is in the store (app.json). */
function storeReviewUrl(): string | null {
  const config = Constants.expoConfig;
  if (Platform.OS === 'ios') {
    const url = config?.ios?.appStoreUrl;
    return url ? `${url}?action=write-review` : null;
  }
  return config?.android?.playStoreUrl ?? null;
}

/**
 * Profile -> Rate MonthFin: the store page to write a review; before MonthFin is in the store,
 * the phone's rating prompt. False when neither can open.
 */
export async function rateMonthFin(): Promise<boolean> {
  const url = storeReviewUrl();
  if (url) {
    try {
      await Linking.openURL(url);
      return true;
    } catch {
      // Fall through to the prompt.
    }
  }
  return requestSystemReview();
}
