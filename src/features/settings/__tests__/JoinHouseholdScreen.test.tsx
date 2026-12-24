import { fireEvent, screen } from '@testing-library/react-native';
import { Stack, router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { act, type ReactNode } from 'react';
import { Text } from 'react-native';

import { joinHousehold } from '@/lib/firebase';

import { JoinHouseholdScreen } from '../JoinHouseholdScreen';

jest.mock('@/features/home/Rise', () => ({
  Rise: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('@/features/home/HeroGradient', () => ({ HeroGradient: () => null }));
jest.mock('@/features/purchase/WashBackdrop', () => ({ WashBackdrop: () => null }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@/lib/session', () => ({ useSession: () => ({ profile: { name: 'Ana' } }) }));
jest.mock('@/lib/firebase', () => {
  class MockFunctionError extends Error {}
  return {
    FunctionError: MockFunctionError,
    joinHousehold: jest.fn(),
  };
});

async function open() {
  await renderRouter(
    {
      _layout: () => <Stack />,
      index: () => <Text>Household screen</Text>,
      join: JoinHouseholdScreen,
    },
    { initialUrl: '/' },
  );
  await act(async () => router.push('/join'));
}

const join = joinHousehold as jest.Mock;

describe('Join a household', () => {
  beforeEach(() => jest.clearAllMocks());

  it('cleans the typed code and joins with the name', async () => {
    join.mockResolvedValue({ householdId: 'h1' });
    await open();
    await fireEvent.changeText(screen.getByLabelText('Invite code'), 'mf-7kq2px');
    expect(screen.getByLabelText('Invite code').props.value).toBe('7KQ2PX');
    await fireEvent.press(screen.getByText('Join household'));
    expect(join).toHaveBeenCalledWith('7KQ2PX', 'Ana');
  });

  it('asks for the whole code before calling the server', async () => {
    await open();
    await fireEvent.changeText(screen.getByLabelText('Invite code'), '7KQ');
    await fireEvent.press(screen.getByText('Join household'));
    expect(join).not.toHaveBeenCalled();
    expect(screen.getByText(/Enter all 6 letters and numbers/)).toBeTruthy();
  });

  it('shows the server’s friendly message when the code is wrong', async () => {
    const { FunctionError } = jest.requireMock('@/lib/firebase') as {
      FunctionError: new (m: string) => Error;
    };
    join.mockRejectedValue(new FunctionError('That code doesn’t match an invite.'));
    await open();
    await fireEvent.changeText(screen.getByLabelText('Invite code'), '7KQ2PX');
    await fireEvent.press(screen.getByText('Join household'));
    expect(await screen.findByText('That code doesn’t match an invite.')).toBeTruthy();
  });
});
