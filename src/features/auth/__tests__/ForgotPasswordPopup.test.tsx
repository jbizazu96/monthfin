import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

import { ForgotPasswordPopup } from '../ForgotPasswordPopup';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

const mockReset = jest.fn<Promise<{ ok: boolean }>, [string]>();
jest.mock('@/lib/firebase', () => ({
  sendPasswordReset: (email: string) => mockReset(email),
}));

async function open(initialEmail = '', onClose = jest.fn()) {
  await renderRouter(
    {
      _layout: () => <Stack />,
      index: () => <ForgotPasswordPopup visible initialEmail={initialEmail} onClose={onClose} />,
    },
    { initialUrl: '/' },
  );
  return onClose;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockReset.mockResolvedValue({ ok: true });
});

describe('Forgot password popup', () => {
  it('starts with the email typed on Log in and sends the link', async () => {
    await open('ana@example.com');
    await fireEvent.press(screen.getByText('Send'));
    expect(mockReset).toHaveBeenCalledWith('ana@example.com');
    await waitFor(() => expect(screen.getByText('Check your email')).toBeTruthy());
  });

  it('asks for a real email first', async () => {
    await open('');
    await fireEvent.changeText(screen.getByLabelText('Email'), 'not-an-email');
    await fireEvent.press(screen.getByText('Send'));
    expect(mockReset).not.toHaveBeenCalled();
    expect(screen.getByText('Enter the email you use for MonthFin.')).toBeTruthy();
  });

  it('answers the same when sending fails', async () => {
    mockReset.mockRejectedValue(new Error('offline'));
    await open('ana@example.com');
    await fireEvent.press(screen.getByText('Send'));
    await waitFor(() => expect(screen.getByText('Check your email')).toBeTruthy());
  });

  it('closes with Cancel', async () => {
    const onClose = await open('ana@example.com');
    await fireEvent.press(screen.getByText('Cancel'));
    expect(onClose).toHaveBeenCalled();
  });
});
