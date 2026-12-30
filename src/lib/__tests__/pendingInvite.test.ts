import { act, renderHook } from '@testing-library/react-native';

import {
  clearPendingInvite,
  setPendingInvite,
  takePendingInvite,
  usePendingInvite,
} from '../pendingInvite';

describe('pending invite', () => {
  it('keeps a code until it is taken', async () => {
    const { result } = await renderHook(() => usePendingInvite());
    expect(result.current).toBeNull();
    await act(async () => setPendingInvite('7KQ2PX'));
    expect(result.current).toBe('7KQ2PX');
    let taken: string | null = null;
    await act(async () => {
      taken = takePendingInvite();
    });
    expect(taken).toBe('7KQ2PX');
    expect(result.current).toBeNull();
    expect(takePendingInvite()).toBeNull();
  });

  it('can be dropped', () => {
    setPendingInvite('ABCDEF');
    clearPendingInvite();
    expect(takePendingInvite()).toBeNull();
  });
});
