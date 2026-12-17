import { fireEvent, render, screen } from '@testing-library/react-native';

import { MoneyInput } from '../MoneyInput';

const noop = () => undefined;

describe('MoneyInput', () => {
  it('keeps what is typed, like "12."', async () => {
    const { rerender } = await render(
      <MoneyInput cents={null} onChange={noop} accessibilityLabel="Amount" />,
    );
    await fireEvent.changeText(screen.getByLabelText('Amount'), '12.');
    // The form gets 1200 back and passes it in again: the text stays as typed.
    await rerender(<MoneyInput cents={1200} onChange={noop} accessibilityLabel="Amount" />);
    expect(screen.getByLabelText('Amount').props.value).toBe('$12.');
  });

  it('empties when the form clears the amount, and shows an amount the form fills in', async () => {
    const { rerender } = await render(
      <MoneyInput cents={14800} onChange={noop} accessibilityLabel="Amount" />,
    );
    expect(screen.getByLabelText('Amount').props.value).toBe('$148');
    await rerender(<MoneyInput cents={null} onChange={noop} accessibilityLabel="Amount" />);
    expect(screen.getByLabelText('Amount').props.value).toBe('');
    await rerender(<MoneyInput cents={2550} onChange={noop} accessibilityLabel="Amount" />);
    expect(screen.getByLabelText('Amount').props.value).toBe('$25.50');
  });

  it('shows empty, never "$NaN", for a missing or broken amount', async () => {
    const { rerender } = await render(
      <MoneyInput cents={undefined as unknown as null} onChange={noop} accessibilityLabel="A" />,
    );
    expect(screen.getByLabelText('A').props.value).toBe('');
    await rerender(<MoneyInput cents={14800} onChange={noop} accessibilityLabel="A" />);
    await rerender(<MoneyInput cents={NaN} onChange={noop} accessibilityLabel="A" />);
    expect(screen.getByLabelText('A').props.value).toBe('');
  });

  it('adds thousands commas while typing and when filled in', async () => {
    const { rerender } = await render(
      <MoneyInput cents={null} onChange={noop} accessibilityLabel="Amount" />,
    );
    await fireEvent.changeText(screen.getByLabelText('Amount'), '1000');
    expect(screen.getByLabelText('Amount').props.value).toBe('$1,000');
    // The next key arrives with the comma in the text; it is regrouped.
    await fireEvent.changeText(screen.getByLabelText('Amount'), '$1,0005');
    expect(screen.getByLabelText('Amount').props.value).toBe('$10,005');
    await rerender(<MoneyInput cents={123456789} onChange={noop} accessibilityLabel="Amount" />);
    expect(screen.getByLabelText('Amount').props.value).toBe('$1,234,567.89');
  });

  it('reports the amount without commas', async () => {
    const onChange = jest.fn();
    await render(<MoneyInput cents={null} onChange={onChange} accessibilityLabel="Amount" />);
    await fireEvent.changeText(screen.getByLabelText('Amount'), '$2,500.5');
    expect(onChange).toHaveBeenLastCalledWith(250050);
  });
});
