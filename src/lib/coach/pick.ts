/**
 * Coach's suggested questions change each time they show (Josue's rule: "not the same every
 * time"). Every place builds a pool of questions that fit what's on screen; this picks `count`
 * of them at random, in a random order. `keepFirst` keeps the pool's first question first
 * (the planning tools put the one that carries the whole plan there).
 */
export function pickQuestions(
  pool: string[],
  count: number,
  { keepFirst = false, random = Math.random }: { keepFirst?: boolean; random?: () => number } = {},
): string[] {
  const unique = [...new Set(pool.filter((question) => question.trim().length > 0))];
  const fixed = keepFirst ? unique.slice(0, 1) : [];
  const rest = keepFirst ? unique.slice(1) : unique;
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [...fixed, ...rest].slice(0, Math.max(0, count));
}

/** One of `options` at random (the welcome-back messages). */
export function pickOne<T>(options: T[], random: () => number = Math.random): T | undefined {
  if (options.length === 0) return undefined;
  return options[Math.min(options.length - 1, Math.floor(random() * options.length))];
}
