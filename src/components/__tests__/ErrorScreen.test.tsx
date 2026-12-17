import { fireEvent, render, screen } from '@testing-library/react-native';

import { ErrorScreen } from '../ErrorScreen';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

describe('ErrorScreen', () => {
  it('says what happened calmly and tries again', async () => {
    const retry = jest.fn();
    await render(<ErrorScreen onRetry={retry} />);
    expect(screen.getByText('Something went wrong')).toBeTruthy();
    expect(screen.getByText(/Your money data is safe/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
