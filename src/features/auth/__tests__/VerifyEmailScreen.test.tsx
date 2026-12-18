import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

import { VerifyEmailScreen } from '../VerifyEmailScreen';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

const mockRecheck = jest.fn<Promise<boolean>, []>();
jest.mock('@/lib/session', () => ({
  useSession: () => ({ user: { email: 'ana@example.com' }, recheckEmail: mockRecheck }),
}));

const mockSend = jest.fn<Promise<{ sent: boolean }>, []>();
const mockSignOut = jest.fn(() => Promise.resolve());
jest.mock('@/lib/firebase', () => {
  class FunctionError extends Error {}
  return {
    FunctionError,
    sendVerifyEmail: () => mockSend(),
    signOutUser: () => mockSignOut(),
  };
});

async function open() {
  await renderRouter(
    { _layout: () => <Stack />, index: () => <VerifyEmailScreen /> },
    { initialUrl: '/' },
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockRecheck.mockResolvedValue(false);
});

describe('Check your email', () => {
  it('explains why and checks once on open', async () => {
    await open();
    expect(screen.getByText('Check your email')).toBeTruthy();
    expect(screen.getByText('ana@example.com')).toBeTruthy();
    expect(mockRecheck).toHaveBeenCalledTimes(1);
  });

  it('says so when the email is not confirmed yet', async () => {
    await open();
    await fireEvent.press(screen.getByText('I’ve confirmed my email'));
    await waitFor(() => expect(screen.getByText(/We don’t see it confirmed yet/)).toBeTruthy());
  });

  it('sends a new email', async () => {
    mockSend.mockResolvedValue({ sent: true });
    await open();
    await fireEvent.press(screen.getByText('Send a new email'));
    await waitFor(() => expect(screen.getByText(/A new link is on its way/)).toBeTruthy());
  });

  it('shows the server message when too many were sent', async () => {
    const { FunctionError } = jest.requireMock('@/lib/firebase');
    mockSend.mockRejectedValue(new FunctionError('We just sent one. Try again in an hour.'));
    await open();
    await fireEvent.press(screen.getByText('Send a new email'));
    await waitFor(() => expect(screen.getByText(/try again in an hour/i)).toBeTruthy());
  });

  it('logs out to use a different account', async () => {
    await open();
    await fireEvent.press(screen.getByText('Use a different account'));
    expect(mockSignOut).toHaveBeenCalled();
  });
});
