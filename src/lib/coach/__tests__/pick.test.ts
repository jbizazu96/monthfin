import { pickOne, pickQuestions } from '../pick';

/** The same "random" numbers every run. */
function sequence(...values: number[]) {
  let i = 0;
  return () => values[i++ % values.length];
}

describe('pickQuestions', () => {
  const pool = ['a', 'b', 'c', 'd', 'e'];

  it('picks the asked number, without repeats or blanks', () => {
    const picked = pickQuestions([...pool, 'a', ' '], 3, { random: sequence(0.9, 0.1, 0.5) });
    expect(picked).toHaveLength(3);
    expect(new Set(picked).size).toBe(3);
    picked.forEach((q) => expect(pool).toContain(q));
  });

  it('changes with the random numbers', () => {
    const one = pickQuestions(pool, 2, { random: sequence(0) });
    const two = pickQuestions(pool, 2, { random: sequence(0.99) });
    expect(one).not.toEqual(two);
  });

  it('can keep the first question first', () => {
    for (const r of [0, 0.5, 0.99]) {
      expect(pickQuestions(pool, 3, { keepFirst: true, random: sequence(r) })[0]).toBe('a');
    }
    expect(pickQuestions(pool, 2)).toHaveLength(2);
  });

  it('copes with small pools and counts', () => {
    expect(pickQuestions(['a'], 3)).toEqual(['a']);
    expect(pickQuestions([], 2)).toEqual([]);
    expect(pickQuestions(pool, -1)).toEqual([]);
  });
});

describe('pickOne', () => {
  it('picks one, or nothing from an empty list', () => {
    expect(pickOne(['x', 'y'], () => 0)).toBe('x');
    expect(pickOne(['x', 'y'], () => 0.999)).toBe('y');
    expect(pickOne(['x', 'y'], () => 1)).toBe('y');
    expect(pickOne([])).toBeUndefined();
    expect(['x', 'y']).toContain(pickOne(['x', 'y']));
  });
});
