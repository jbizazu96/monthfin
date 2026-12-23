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

/**
 * The categories a deleted one's entries can move to: the other active ones of the same kind.
 * Empty means it is the last of its kind, which stays (Quick add always needs one).
 */
export function moveTargets<R extends { id: string; kind: Category['kind'] }>(
  active: R[],
  row: R,
): R[] {
  return active.filter((r) => r.kind === row.kind && r.id !== row.id);
}
