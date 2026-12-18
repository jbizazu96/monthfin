import { fireEvent, screen } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import { clearRemovedNote } from '@/lib/firebase';

import { RemovedNotice } from '../RemovedNotice';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@/lib/firebase', () => ({
  clearRemovedNote: jest.fn(() => Promise.resolve()),
  reportWriteError: () => () => undefined,
  signOutUser: jest.fn(),
}));

const removed = { householdName: 'Josue’s household', ownerName: 'Josue', at: null };

async function open() {
  await renderRouter(
    {
      _layout: () => <Stack />,
      index: () => <RemovedNotice uid="kerene" removed={removed} />,
      join: () => <Text>Join screen</Text>,
    },
    { initialUrl: '/' },
  );
}

describe('Removed from a household', () => {
  beforeEach(() => jest.clearAllMocks());

  it('says which household, who removed them, and who to ask', async () => {
    await open();
    expect(screen.getByText('You’re no longer in Josue’s household')).toBeTruthy();
    expect(screen.getByText(/Josue removed you from this budget/)).toBeTruthy();
    expect(screen.getByText(/ask Josue for a new invite code/)).toBeTruthy();
  });

  it('starting their own budget clears the note', async () => {
    await open();
    await fireEvent.press(screen.getByText('Start my own budget'));
    expect(clearRemovedNote).toHaveBeenCalledWith('kerene');
  });

  it('a new code clears the note and opens Join', async () => {
    await open();
    await fireEvent.press(screen.getByText('I have a new invite code'));
    expect(clearRemovedNote).toHaveBeenCalledWith('kerene');
    expect(await screen.findByText('Join screen')).toBeTruthy();
  });
});
