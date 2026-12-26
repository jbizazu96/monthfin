import { paywallInstead } from '@/lib/paywall';
import {
  collection,
  deleteField,
  doc,
  getDocs,
  increment,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from '@react-native-firebase/firestore';

import { movePlan } from '@/lib/money/budget';
import type { Category } from '@/types';

import { db } from './app';
import { paths, refs } from './paths';

/**
 * Archive a category (the check-in plan's trash button): it leaves the lists and forms, its
 * entries stay, and it can be restored in Categories and budgets. Not awaited by screens.
 */
export function archiveCategory(hid: string, id: string): Promise<void> {
  if (paywallInstead()) return Promise.resolve();
  return updateDoc(doc(db, paths.sub(hid, 'categories'), id), { archived: true, quick: false });
}

/**
 * Add a category from a form ("+ Add category"). Returns its id right away, so the form can
 * pick it, and the save itself (not awaited by screens: it works offline).
 */
export function createCategory(
  hid: string,
  category: Pick<Category, 'name' | 'kind' | 'order'>,
): { id: string; saved: Promise<void> } {
  const ref = doc(collection(db, paths.sub(hid, 'categories')));
  const saved = setDoc(ref, {
    name: category.name.trim().slice(0, 40),
    kind: category.kind,
    // The icon comes from the name (see iconKeys.ts); 'circle' is the plain fallback.
    icon: 'circle',
    order: category.order,
    quick: false,
    archived: false,
  });
  return { id: ref.id, saved };
}

/** How many entries and repeating bills or income use a category (from the phone's copy offline). */
export async function categoryUsage(
  hid: string,
  categoryId: string,
): Promise<{ entries: number; bills: number }> {
  const [entries, bills] = await Promise.all([
    getDocs(query(refs.entries(hid), where('categoryId', '==', categoryId))),
    getDocs(query(refs.recurring(hid), where('template.categoryId', '==', categoryId))),
  ]);
  return { entries: entries.size, bills: bills.size };
}

/** Firestore takes at most 500 writes a batch; stay well under. */
const BATCH_WRITES = 400;

/**
 * Delete a category (Josue's rule): its entries and repeating bills or income move to `moveTo`,
 * and so do its amount in every month's totals and its plan in every month's budget; then the
 * category goes. Without `moveTo` (an unused category) its plan is simply dropped. Entries go in
 * batches of 400; the month totals, plans, bills and the delete come last, in one batch.
 */
export async function deleteCategory(
  hid: string,
  categoryId: string,
  moveTo: string | null,
): Promise<void> {
  if (paywallInstead()) return;
  const [entries, bills, months, budgets] = await Promise.all([
    getDocs(query(refs.entries(hid), where('categoryId', '==', categoryId))),
    getDocs(query(refs.recurring(hid), where('template.categoryId', '==', categoryId))),
    getDocs(refs.months(hid)),
    getDocs(refs.budgets(hid)),
  ]);
  const commits: Promise<void>[] = [];
  if (moveTo) {
    for (let i = 0; i < entries.docs.length; i += BATCH_WRITES) {
      const batch = writeBatch(db);
      for (const entry of entries.docs.slice(i, i + BATCH_WRITES)) {
        batch.update(doc(db, paths.sub(hid, 'entries'), entry.id), {
          categoryId: moveTo,
          updatedAt: serverTimestamp(),
        });
      }
      commits.push(batch.commit());
    }
  }
  const batch = writeBatch(db);
  for (const month of months.docs) {
    const cents = month.data().byCategory[categoryId];
    if (cents === undefined) continue;
    batch.update(doc(db, paths.sub(hid, 'months'), month.id), {
      [`byCategory.${categoryId}`]: deleteField(),
      ...(moveTo && cents !== 0 ? { [`byCategory.${moveTo}`]: increment(cents) } : {}),
    });
  }
  for (const budget of budgets.docs) {
    const plan = budget.data().plannedCents;
    if (plan[categoryId] === undefined) continue;
    batch.set(refs.budget(hid, budget.id), {
      id: budget.id,
      plannedCents: movePlan(plan, categoryId, moveTo),
    });
  }
  for (const bill of bills.docs) {
    // An unused category has no bills, so there is always somewhere to move them.
    if (moveTo) {
      batch.update(doc(db, paths.sub(hid, 'recurring'), bill.id), {
        'template.categoryId': moveTo,
      });
    }
  }
  batch.delete(doc(db, paths.sub(hid, 'categories'), categoryId));
  commits.push(batch.commit());
  await Promise.all(commits);
}
