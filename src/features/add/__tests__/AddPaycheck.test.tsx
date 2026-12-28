import { fireEvent, render, screen } from '@testing-library/react-native';
import { act } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { pressDialogButton, resetDialogs, shownDialogs } from '@/lib/dialog';
import { recordPayday } from '@/lib/firebase';

import { AddScreen } from '../AddScreen';

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The animated parts need the animation library, which can't run in tests: plain stand-ins.
jest.mock('react-native-reanimated', () => ({ useReducedMotion: () => true }));
jest.mock('../PickTiles', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    PickTiles: ({
      tiles,
      onPick,
    }: {
      tiles: { id: string; label: string }[];
      onPick: (id: string) => void;
    }) =>
      tiles.map((tile) => (
        <Pressable key={tile.id} onPress={() => onPick(tile.id)}>
          <Text>{tile.label}</Text>
        </Pressable>
      )),
  };
});
jest.mock('../LiveAmount', () => ({ LiveAmount: () => null }));
jest.mock('../KindBackdrop', () => ({ KindBackdrop: () => null }));
jest.mock('../SavedBadge', () => ({ SavedBadge: () => null }));
jest.mock('../ImpactCard', () => ({ ImpactCard: () => null }));
jest.mock('@/components/GlassSwitch', () => ({
  GlassSwitch: jest.requireActual('@/components/SegmentedControl').SegmentedControl,
}));
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => ({ kind: 'income' }),
  usePreventRemove: () => () => undefined,
  useIsFocused: () => true,
  useNavigation: () => ({ addListener: () => () => {}, getParent: () => undefined }),
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@/lib/session', () => ({
  useHousehold: () => ({
    household: { id: 'h1', members: { u1: { name: 'Josue' } } },
    user: { uid: 'u1' },
    profile: { name: 'Josue' },
  }),
}));
jest.mock('@/lib/hooks/useToday', () => ({ useToday: () => '2026-12-18' }));
jest.mock('@/lib/haptics', () => ({
  tapHaptic: () => undefined,
  successHaptic: () => undefined,
  warningHaptic: () => undefined,
}));

const paycheck = (id: string, name: string) => ({
  id,
  name,
  template: { type: 'income', amountCents: 250000, memberId: 'u1', categoryId: 'pay' },
  frequency: 'biweekly',
  // Every 2 weeks: Dec 5 (before they started) and Dec 19 (next, a day ahead).
  nextDate: '2026-12-19',
  remind: true,
  estimate: true,
});
let mockRecurring = [paycheck('josue', 'Josue’s paycheck')];
let mockEntries: unknown[] = [];

jest.mock('@/lib/firebase', () => ({
  useAccounts: () => [],
  useBalanceEntries: () => [],
  useBudgets: () => [],
  useCategories: () => [
    { id: 'pay', name: 'Paycheck', kind: 'income', icon: 'briefcase', order: 0, quick: true },
    { id: 'other', name: 'Other income', kind: 'income', icon: 'plus', order: 1, quick: true },
  ],
  useEntriesInMonth: () => mockEntries,
  useGoals: () => [],
  useMonth: () => null,
  useRecurring: () => mockRecurring,
  useReminderSettings: () => null,
  useStreak: () => null,
  createEntry: jest.fn(() => Promise.resolve()),
  createPayment: jest.fn(() => Promise.resolve()),
  createEntryForNewGoalSavings: jest.fn(() => Promise.resolve()),
  recordPayday: jest.fn(() => Promise.resolve()),
  reportWriteError: () => () => undefined,
}));

async function openIncome() {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <AddScreen />
    </SafeAreaProvider>,
  );
  for (const key of ['5', '0', '0', '0', '0']) await fireEvent.press(screen.getByLabelText(key));
  await fireEvent.press(screen.getByText('Paycheck'));
}

describe('Quick add paycheck', () => {
  beforeEach(() => {
    resetDialogs();
    jest.clearAllMocks();
    mockRecurring = [paycheck('josue', 'Josue’s paycheck')];
    mockEntries = [];
  });

  it('needs a payday, then logs it on that payday', async () => {
    await openIncome();
    await fireEvent.press(screen.getByText('Save'));
    expect(screen.getByText('Pick which payday this is.')).toBeTruthy();
    expect(recordPayday).not.toHaveBeenCalled();

    // Dec 19 is next and a day ahead: paid early, so "Paid on" starts today.
    await fireEvent.press(screen.getByLabelText('Saturday, December 19'));
    await fireEvent.press(screen.getByText('Save'));
    expect(recordPayday).toHaveBeenCalledWith(
      'h1',
      expect.objectContaining({ id: 'josue' }),
      { amountCents: 50000, date: '2026-12-18', memberId: 'u1', note: undefined },
      true,
    );
  });

  it('logs a payday from before they started without moving the next one', async () => {
    await openIncome();
    await fireEvent.press(screen.getByLabelText('Saturday, December 5'));
    await fireEvent.press(screen.getByText('Save'));
    expect(recordPayday).toHaveBeenCalledWith(
      'h1',
      expect.anything(),
      expect.objectContaining({ date: '2026-12-05' }),
      false,
    );
  });

  it('shows a logged payday as received', async () => {
    mockEntries = [
      {
        id: 'e1',
        type: 'income',
        amountCents: 250000,
        date: '2026-12-06',
        month: '2026-12',
        memberId: 'u1',
        recurringId: 'josue',
      },
    ];
    await openIncome();
    expect(screen.getByLabelText('Saturday, December 5, Received')).toBeTruthy();
  });

  it('says when every payday is in, and offers Other income', async () => {
    mockRecurring = [{ ...paycheck('josue', 'Josue’s paycheck'), nextDate: '2027-01-01' }];
    mockEntries = ['2026-12-04', '2026-12-18'].map((date, i) => ({
      id: `e${i}`,
      type: 'income',
      amountCents: 250000,
      date,
      month: '2026-12',
      memberId: 'u1',
      recurringId: 'josue',
    }));
    await openIncome();
    const message =
      'Every December payday of Josue’s paycheck is already logged. If this is extra pay, log it as Other income.';
    expect(screen.getByText(message)).toBeTruthy();
    await fireEvent.press(screen.getByText('Save'));
    expect(screen.getAllByText(message)).toHaveLength(2);
    expect(recordPayday).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Log as Other income'));
    expect(screen.queryByText('Which payday?')).toBeNull();
  });

  it('asks whose paycheck when there are two', async () => {
    mockRecurring = [
      paycheck('josue', 'Josue’s paycheck'),
      paycheck('kerene', 'Kerene’s paycheck'),
    ];
    await openIncome();
    await fireEvent.press(screen.getByText('Save'));
    expect(screen.getByText('Pick whose paycheck this is.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Kerene’s paycheck'));
    expect(screen.getByText('Which payday?')).toBeTruthy();
  });

  it('offers Other income for a day that is no payday', async () => {
    await openIncome();
    await fireEvent.press(screen.getByText('Pick the day it came'));
    await fireEvent.press(screen.getByLabelText('Saturday, December 12'));
    expect(shownDialogs()[0]?.title).toBe('This doesn’t match your pay');
    await act(async () => pressDialogButton('Log as Other income'));
    await fireEvent.press(screen.getByText('Save'));
    // Other income needs its note, so nothing is saved as a paycheck.
    expect(recordPayday).not.toHaveBeenCalled();
    expect(screen.getByText('Add a note, so you know later what it was.')).toBeTruthy();
  });
});
