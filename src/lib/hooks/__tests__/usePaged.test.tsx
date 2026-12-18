import { act, renderHook } from '@testing-library/react-native';

import { pageOf, PAGE_SIZE, usePaged } from '../usePaged';

const items = Array.from({ length: 23 }, (_, i) => i);

describe('pages of 10', () => {
  it('shows 10 per page', () => {
    expect(PAGE_SIZE).toBe(10);
    expect(pageOf(items, 1)).toEqual(items.slice(0, 10));
    expect(pageOf(items, 3)).toEqual(items);
    expect(pageOf([], 1)).toEqual([]);
  });

  it('View more shows the next 10, and a new key starts over', async () => {
    const { result, rerender } = await renderHook(
      ({ key }: { key: string }) => usePaged(items, key),
      {
        initialProps: { key: '2026-12' },
      },
    );
    expect(result.current.shown).toHaveLength(10);
    expect(result.current.hidden).toBe(13);
    await act(() => result.current.showMore());
    expect(result.current.shown).toHaveLength(20);
    expect(result.current.hidden).toBe(3);
    await act(() => result.current.showMore());
    expect(result.current.hidden).toBe(0);
    await rerender({ key: '2026-11' });
    expect(result.current.shown).toHaveLength(10);
  });
});
