import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Stack, router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { act, type ReactNode } from 'react';
import { Text } from 'react-native';

import { sendPartnerInvite } from '@/features/settings/sendPartnerInvite';

import { InvitePartnerStep } from '../InvitePartnerStep';

jest.mock('@/features/home/Rise', () => ({
  Rise: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('@/features/home/HeroGradient', () => ({ HeroGradient: () => null }));
jest.mock('@/features/purchase/WashBackdrop', () => ({ WashBackdrop: () => null }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@/features/settings/sendPartnerInvite', () => ({ sendPartnerInvite: jest.fn() }));

const send = sendPartnerInvite as jest.Mock;

async function open(onDone: (sent: boolean) => void, partnerName = 'Alex') {
  const Step = () => (
    <InvitePartnerStep fromName="Josue" partnerName={partnerName} onDone={onDone} />
  );
  await renderRouter(
    { _layout: () => <Stack />, index: () => <Text>Ready</Text>, join: Step },
    { initialUrl: '/' },
  );
  await act(async () => router.push('/join'));
}

beforeEach(() => send.mockReset());

describe('Invite your partner after All set', () => {
  it('names the partner and goes on once the invite is shared', async () => {
    send.mockResolvedValue(true);
    const onDone = jest.fn();
    await open(onDone);
    expect(screen.getByText('Invite Alex to your budget')).toBeTruthy();
    await fireEvent.press(screen.getByText('Send invite to Alex'));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(true));
    expect(send).toHaveBeenCalledWith('Josue');
  });

  it('stays when the share menu is closed without sending', async () => {
    send.mockResolvedValue(false);
    const onDone = jest.fn();
    await open(onDone);
    await fireEvent.press(screen.getByText('Send invite to Alex'));
    await waitFor(() => expect(send).toHaveBeenCalled());
    expect(onDone).not.toHaveBeenCalled();
  });

  it('says what went wrong, and Not now still goes on', async () => {
    send.mockRejectedValue(new Error('No connection right now.'));
    const onDone = jest.fn();
    await open(onDone, '');
    expect(screen.getByText('Invite your partner to your budget')).toBeTruthy();
    await fireEvent.press(screen.getByText('Send invite to your partner'));
    expect(await screen.findByText('No connection right now.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Not now'));
    expect(onDone).toHaveBeenCalledWith(false);
  });
});
