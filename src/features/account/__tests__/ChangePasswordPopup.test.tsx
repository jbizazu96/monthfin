import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

import { pressDialogButton, resetDialogs, shownDialogs } from '@/lib/dialog';

import { ChangePasswordPopup } from '../ChangePasswordPopup';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

const mockChange = jest.fn<Promise<void>, [string, string]>();
jest.mock('@/lib/firebase', () => ({
  changePassword: (a: string, b: string) => mockChange(a, b),
  changePasswordError: (e: { code?: string }) =>
    e?.code === 'auth/invalid-credential' ? 'Your current password isn’t right. Try again.' : 'x',
}));

async function open(onClose = jest.fn()) {
  await renderRouter(
    { _layout: () => <Stack />, index: () => <ChangePasswordPopup visible onClose={onClose} /> },
    { initialUrl: '/' },
  );
  return onClose;
}

async function type(current: string, next: string, again: string) {
  await fireEvent.changeText(screen.getByLabelText('Current password'), current);
  await fireEvent.changeText(screen.getByLabelText('New password'), next);
  await fireEvent.changeText(screen.getByLabelText('Type it again'), again);
}

beforeEach(() => {
  jest.clearAllMocks();
  resetDialogs();
});

describe('Change password', () => {
  it('checks the new password before asking Firebase', async () => {
    await open();
    await type('oldpass1', 'short', 'short');
    await fireEvent.press(screen.getByText('Save new password'));
    expect(screen.getByText('Use at least 8 characters.')).toBeTruthy();
    await type('oldpass1', 'newpass12', 'newpass13');
    await fireEvent.press(screen.getByText('Save new password'));
    expect(screen.getByText('The passwords don’t match.')).toBeTruthy();
    expect(mockChange).not.toHaveBeenCalled();
  });

  it('changes it, closes and says so', async () => {
    mockChange.mockResolvedValue();
    const onClose = await open();
    await type('oldpass1', 'newpass12', 'newpass12');
    await fireEvent.press(screen.getByText('Save new password'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(mockChange).toHaveBeenCalledWith('oldpass1', 'newpass12');
    expect(shownDialogs().some((d) => d.title === 'Password changed')).toBe(true);
  });

  it('says when the current password is wrong', async () => {
    mockChange.mockRejectedValue({ code: 'auth/invalid-credential' });
    await open();
    await type('wrongpass1', 'newpass12', 'newpass12');
    await fireEvent.press(screen.getByText('Save new password'));
    await waitFor(() => expect(screen.getByText(/current password isn’t right/)).toBeTruthy());
  });

  it('asks before dropping what was typed', async () => {
    const onClose = await open();
    await type('oldpass1', '', '');
    await fireEvent.press(screen.getByText('Cancel'));
    expect(shownDialogs()[0]?.title).toBe('Change your password?');
    await pressDialogButton('NO');
    expect(onClose).toHaveBeenCalled();
  });
});
