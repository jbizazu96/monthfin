import { fireEvent, screen } from '@testing-library/react-native';
import { Stack, router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { act } from 'react';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { pressDialogButton, resetDialogs, shownDialogs } from '@/lib/dialog';
import { saveReminderSettings } from '@/lib/firebase';
import { refreshReminders } from '@/lib/notifications';

import { RemindersSettingsScreen } from '../RemindersSettingsScreen';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@/lib/session', () => ({
  useHousehold: () => ({
    household: { id: 'h1', members: { u1: { name: 'Josue' } } },
    user: { uid: 'u1' },
    profile: { name: 'Josue' },
  }),
}));
jest.mock('@/features/home/Rise', () => ({
  Rise: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/features/home/HeroGradient', () => ({ HeroGradient: () => null }));
jest.mock('@/features/purchase/WashBackdrop', () => ({ WashBackdrop: () => null }));
jest.mock('@/lib/hooks/useToday', () => ({ useToday: () => '2026-12-03' }));
jest.mock('@/lib/notifications', () => ({
  ...jest.requireActual('@/lib/notifications'),
  notificationsAllowed: jest.fn(() => Promise.resolve(true)),
  requestNotificationPermission: jest.fn(() => Promise.resolve(true)),
  refreshReminders: jest.fn(() => Promise.resolve()),
}));
jest.mock('@/lib/firebase', () => ({
  useReminderSettings: () => ({
    ...jest.requireActual('@/lib/notifications').DEFAULT_REMINDERS,
    timeZone: 'America/Chicago',
  }),
  useRecurring: () => [],
  useStreak: () => null,
  useCheckinsSettled: () => [],
  useMonths: () => ({}),
  saveReminderSettings: jest.fn(() => Promise.resolve()),
  resetAlertRecord: jest.fn(() => Promise.resolve()),
  reportWriteError: () => () => undefined,
}));

const save = saveReminderSettings as jest.Mock;
const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

async function open() {
  await renderRouter(
    {
      _layout: () => (
        <SafeAreaProvider initialMetrics={metrics}>
          <Stack />
        </SafeAreaProvider>
      ),
      index: () => <Text>Profile screen</Text>,
      'settings/reminders': RemindersSettingsScreen,
    },
    { initialUrl: '/' },
  );
  await act(async () => router.push('/settings/reminders'));
}

const paydays = () => screen.getByRole('checkbox', { name: /Paydays/ });

describe('Reminders', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetDialogs();
  });

  it('keeps a change on the page until Activate, then saves and sets it', async () => {
    await open();
    await fireEvent.press(paydays());
    expect(paydays().props.accessibilityState.checked).toBe(false);
    expect(save).not.toHaveBeenCalled();
    await act(async () => fireEvent.press(screen.getByText('Activate')));
    expect(save).toHaveBeenCalledWith('u1', expect.objectContaining({ paydays: false }));
    expect(refreshReminders).toHaveBeenCalled();
    expect(shownDialogs().at(-1)?.title).toBe('Reminders are on');
  });

  it('asks on Back; NO leaves without saving', async () => {
    await open();
    await fireEvent.press(paydays());
    await act(async () => fireEvent.press(screen.getByText('Profile')));
    expect(shownDialogs().at(-1)?.title).toBe('Activate your reminders?');
    await act(async () => pressDialogButton('NO'));
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByText('Profile screen')).toBeTruthy();
  });

  it('asks on Back; YES saves and activates', async () => {
    await open();
    await fireEvent.press(paydays());
    await act(async () => fireEvent.press(screen.getByText('Profile')));
    await act(async () => pressDialogButton('YES'));
    expect(save).toHaveBeenCalledWith('u1', expect.objectContaining({ paydays: false }));
    expect(refreshReminders).toHaveBeenCalled();
  });

  it('leaves without asking when a change was put back', async () => {
    await open();
    await fireEvent.press(paydays());
    await fireEvent.press(paydays());
    await act(async () => fireEvent.press(screen.getByText('Profile')));
    expect(shownDialogs()).toHaveLength(0);
    expect(screen.getByText('Profile screen')).toBeTruthy();
  });
});
