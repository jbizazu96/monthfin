import { collection, doc, setDoc } from '@react-native-firebase/firestore';

import type { Category } from '@/types';

import { db } from './app';
import { paths } from './paths';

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
