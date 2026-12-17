import { fireEvent, screen } from '@testing-library/react-native';
import { Stack, router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { act } from 'react';
import { Alert, Text } from 'react-native';

import { createCategory } from '@/lib/firebase';

import { BillFormScreen } from '../BillFormScreen';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@/lib/session', () => ({
  useHousehold: () => ({
    household: { id: 'h1', members: { u1: { name: 'Josue' } } },
    user: { uid: 'u1' },
    profile: { name: 'Josue' },
  }),
}));
jest.mock('@/lib/hooks/useToday', () => ({ useToday: () => '2026-12-16' }));
jest.mock('@/lib/firebase', () => ({
  useCategories: () => [{ id: 'rent', name: 'Rent', kind: 'expense', icon: 'home', order: 0 }],
  useAccounts: () => [],
  useRecurring: () => [],
  useReminderSettings: () => undefined,
  createRecurring: jest.fn(() => Promise.resolve()),
  updateRecurring: jest.fn(() => Promise.resolve()),
  deleteRecurring: jest.fn(() => Promise.resolve()),
  createDebt: jest.fn(() => Promise.resolve()),
  createCategory: jest.fn(() => ({ id: 'new-cat', saved: Promise.resolve() })),
  reportWriteError: () => () => undefined,
}));

describe('New recurring item', () => {
  afterEach(() => jest.restoreAllMocks());

  it('asks YES / NO before Cancel drops what was typed', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await renderRouter(
      {
        _layout: () => <Stack />,
        index: () => <Text>Bills</Text>,
        'bills/new': BillFormScreen,
      },
      { initialUrl: '/' },
    );
    await act(async () => router.push('/bills/new'));
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Car insurance');
    await fireEvent.press(screen.getByText('Cancel'));
    expect(alert).toHaveBeenCalledWith(
      'Save your changes?',
      expect.any(String),
      expect.any(Array),
      expect.any(Object),
    );
  });

  async function openForm(url = '/bills/new') {
    await renderRouter(
      {
        _layout: () => <Stack />,
        index: () => <Text>Bills</Text>,
        'bills/new': BillFormScreen,
        'bills/[id]': BillFormScreen,
      },
      { initialUrl: '/' },
    );
    await act(async () => router.push(url as '/bills/new'));
  }

  it('toggles the reminder checkbox, and that counts as a change', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await openForm();
    const box = screen.getByRole('checkbox');
    expect(box.props.accessibilityState.checked).toBe(true);
    await fireEvent.press(box);
    expect(screen.getByRole('checkbox').props.accessibilityState.checked).toBe(false);
    await fireEvent.press(screen.getByText('Cancel'));
    expect(alert).toHaveBeenCalled();
  });

  it('asks for a debt typed under Debt payment, and NO leaves', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await openForm();
    await fireEvent.press(screen.getByText('Debt payment'));
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Car loan');
    await fireEvent.press(screen.getByText('Cancel'));
    expect(alert).toHaveBeenCalledTimes(1);
    const buttons = alert.mock.calls[0][2] as { text: string; onPress: () => void }[];
    await act(async () => buttons.find((b) => b.text === 'NO')?.onPress());
    expect(screen.getByText('Bills')).toBeTruthy();
  });

  it('does not ask when nothing was changed', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await openForm();
    await fireEvent.press(screen.getByText('Cancel'));
    expect(alert).not.toHaveBeenCalled();
    expect(screen.getByText('Bills')).toBeTruthy();
  });

  it('adds a missing category from the form', async () => {
    await openForm();
    await fireEvent.press(screen.getByText('+ Add category'));
    // The popup's Name field comes after the form's own.
    const names = screen.getAllByLabelText('Name');
    await fireEvent.changeText(names[names.length - 1], ' Pets ');
    await fireEvent.press(screen.getByText('Add category'));
    expect(createCategory).toHaveBeenCalledWith('h1', { name: 'Pets', kind: 'expense', order: 1 });
  });

  it('empties every amount box when switching between all three types', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await openForm();
    const answerNo = async () => {
      const buttons = alert.mock.calls.at(-1)?.[2] as { text: string; onPress: () => void }[];
      await act(async () => buttons.find((b) => b.text === 'NO')?.onPress());
    };
    const values = () =>
      screen.queryAllByLabelText(/Amount|Left to pay|Monthly payment/).map((el) => el.props.value);
    for (const [from, to] of [
      ['Bill', 'Income'],
      ['Income', 'Debt payment'],
      ['Debt payment', 'Bill'],
      ['Bill', 'Debt payment'],
      ['Debt payment', 'Income'],
      ['Income', 'Bill'],
    ]) {
      for (const box of screen.queryAllByLabelText(/Amount|Left to pay|Monthly payment/)) {
        await fireEvent.changeText(box, '148');
      }
      expect(values().every((v) => v === '$148')).toBe(true);
      await fireEvent.press(screen.getByText(to));
      await answerNo();
      expect({ from, to, values: values() }).toEqual({
        from,
        to,
        values: values().map(() => ''),
      });
    }
  });

  it('starts Income empty, asking first when a bill was typed', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await openForm();
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Car insurance');
    await fireEvent.changeText(screen.getByLabelText('Amount'), '148');
    expect(screen.getByLabelText('Amount').props.value).toBe('$148');
    await fireEvent.press(screen.getByText('Income'));
    expect(alert).toHaveBeenCalledWith(
      'Save this first?',
      'You started a bill. Do you want to save it before switching?',
      expect.any(Array),
      expect.any(Object),
    );
    const buttons = alert.mock.calls[0][2] as { text: string; onPress: () => void }[];
    await act(async () => buttons.find((b) => b.text === 'NO')?.onPress());
    expect(screen.getByLabelText('Name').props.value).toBe('');
    expect(screen.getByLabelText('Amount').props.value).toBe('');
    // Nothing typed now: switching back doesn't ask.
    await fireEvent.press(screen.getByText('Bill'));
    expect(alert).toHaveBeenCalledTimes(1);
  });
});
