import { renderHook } from '@testing-library/react-native';

import { useStepChanged } from '../useStepChanged';

describe('useStepChanged', () => {
  it('is false until something changes, and false again once it matches what was saved', async () => {
    const { result, rerender } = await renderHook(
      ({ onScreen, saved }: { onScreen: unknown; saved: unknown }) =>
        useStepChanged(onScreen, saved),
      { initialProps: { onScreen: { name: '' }, saved: undefined as unknown } },
    );
    expect(result.current).toBe(false); // just opened: nothing typed
    await rerender({ onScreen: { name: 'Maria' }, saved: undefined });
    expect(result.current).toBe(true); // typed, not saved
    await rerender({ onScreen: { name: 'Maria' }, saved: { name: 'Maria' } });
    expect(result.current).toBe(false); // Continue saved it
    await rerender({ onScreen: { name: '' }, saved: { name: 'Maria' } });
    expect(result.current).toBe(false); // back to how it opened
  });
});
