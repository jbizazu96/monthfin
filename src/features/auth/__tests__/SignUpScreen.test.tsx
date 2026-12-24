import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import type { ReactNode } from 'react';

import { resetDialogs, shownDialogs } from '@/lib/dialog';

import { SignUpScreen } from '../SignUpScreen';

jest.mock('@/features/home/Rise', () => ({
  Rise: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('@/features/home/HeroGradient', () => ({ HeroGradient: () => null }));
jest.mock('@/features/purchase/WashBackdrop', () => ({ WashBackdrop: () => null }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

const mockSignUp = jest.fn<Promise<{ emailSent: boolean }>, [unknown]>();
jest.mock('@/lib/firebase', () => ({
  friendlyAuthError: () => 'Something went wrong.',
  signUpWithEmail: (input: unknown) => mockSignUp(input),
}));
jest.mock('@/lib/session', () => ({
  useSession: () => ({ whileSigningUp: (task: () => Promise<unknown>) => task() }),
}));

async function fillAndCreate() {
  await renderRouter(
    { _layout: () => <Stack />, index: () => <SignUpScreen /> },
    { initialUrl: '/' },
  );
  await fireEvent.changeText(screen.getByLabelText('First name'), 'Ana');
  await fireEvent.changeText(screen.getByLabelText('Last name'), 'Lee');
  await fireEvent.changeText(screen.getByLabelText('Email'), 'ana@example.com');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'secret123');
  await fireEvent.changeText(screen.getByLabelText('Confirm password'), 'secret123');
  await fireEvent.press(screen.getByText('Create account'));
}

beforeEach(() => {
  jest.clearAllMocks();
  resetDialogs();
});

describe('Create account', () => {
  it('says the account is created and the email sent, with Back to log in', async () => {
    mockSignUp.mockResolvedValue({ emailSent: true });
    await fillAndCreate();
    await waitFor(() => expect(shownDialogs()).toHaveLength(1));
    const [dialog] = shownDialogs();
    expect(dialog.title).toBe('Your account is created');
    expect(dialog.message).toContain('ana@example.com');
    expect(dialog.confirm.label).toBe('Back to log in');
  });

  it('says so when the email could not be sent', async () => {
    mockSignUp.mockResolvedValue({ emailSent: false });
    await fillAndCreate();
    await waitFor(() => expect(shownDialogs()).toHaveLength(1));
    expect(shownDialogs()[0].message).toContain('Send a new email');
  });
});
