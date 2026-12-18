import { fireEvent, screen } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

import { MeetCoach } from '../MeetCoach';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

async function open(onAgree: (notes: boolean) => void) {
  await renderRouter(
    {
      _layout: () => <Stack />,
      index: () => <MeetCoach onAgree={onAgree} onNotNow={jest.fn()} />,
    },
    { initialUrl: '/' },
  );
}

describe('Meet Coach', () => {
  it('asks about notes up front, off unless they tick it', async () => {
    const onAgree = jest.fn();
    await open(onAgree);
    expect(screen.getByText('Let Coach see notes')).toBeTruthy();
    await fireEvent.press(screen.getByText('Start with Coach'));
    expect(onAgree).toHaveBeenCalledWith(false);
  });

  it('saves notes on when they tick it', async () => {
    const onAgree = jest.fn();
    await open(onAgree);
    await fireEvent.press(screen.getByText('Let Coach see notes'));
    await fireEvent.press(screen.getByText('Start with Coach'));
    expect(onAgree).toHaveBeenCalledWith(true);
  });
});
