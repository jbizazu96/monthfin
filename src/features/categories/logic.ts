import type { Category } from '@/types';

/** A category of this kind with the same name (ignoring case and spaces), if there is one. */
export function findCategory(
  categories: Category[],
  kind: Category['kind'],
  name: string,
): Category | undefined {
  const wanted = name.trim().toLowerCase();
  return categories.find((c) => c.kind === kind && c.name.trim().toLowerCase() === wanted);
}

/** The order for a new category: after all the others. */
export function nextOrder(categories: Category[]): number {
  return categories.reduce((max, c) => Math.max(max, c.order), -1) + 1;
}
