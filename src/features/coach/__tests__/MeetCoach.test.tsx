import { fireEvent, screen } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

import { MeetCoach } from '../MeetCoach';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

async function open(onAgree: () => void) {
  await renderRouter(
    {
      _layout: () => <Stack />,
      index: () => <MeetCoach onAgree={onAgree} onNotNow={jest.fn()} />,
    },
    { initialUrl: '/' },
  );
}

describe('Meet Coach', () => {
  it('says Coach sees the notes of the biggest entries, with no switch to tick', async () => {
    const onAgree = jest.fn();
    await open(onAgree);
    expect(screen.getByText(/amount and note/)).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
    await fireEvent.press(screen.getByText('Try 3 free questions a month'));
    expect(onAgree).toHaveBeenCalled();
  });
});
