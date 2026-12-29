import type { ReactNode } from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { Stack, router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { act } from 'react';
import { Text } from 'react-native';

import { pressDialogButton, resetDialogs, shownDialogs } from '@/lib/dialog';

import {
  archiveCategory,
  createEntry,
  deleteEntry,
  saveCheckin,
  setGoalDate,
  setGoalMonthly,
} from '@/lib/firebase';

import { PlanScreen } from '../PlanScreen';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@/lib/session', () => ({
  useHousehold: () => ({
    household: { id: 'h1', members: { u1: { name: 'Josue' } } },
    user: { uid: 'u1' },
    profile: { name: 'Josue' },
  }),
}));
jest.mock('@/lib/hooks/useToday', () => ({ useToday: () => '2026-12-03' }));
jest.mock('@/features/home/Rise', () => ({
  Rise: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('@/features/home/HeroGradient', () => ({ HeroGradient: () => null }));
jest.mock('@/features/purchase/WashBackdrop', () => ({ WashBackdrop: () => null }));

const mockSummary = (byCategory: Record<string, number>) => ({
  incomeCents: 400000,
  spentCents: 0,
  savedCents: 0,
  debtPaidCents: 0,
  newDebtCents: 0,
  byCategory,
  entryCount: 4,
});

const startCategories = () => [
  { id: 'food', name: 'Food', kind: 'expense', icon: 'circle', order: 0 },
  { id: 'misc', name: 'Misc', kind: 'expense', icon: 'circle', order: 1 },
];
let mockCategories = startCategories();
let mockCheckins: string[] = [];
let mockNextEntries: {
  id: string;
  type: string;
  amountCents: number;
  date: string;
  month: string;
}[] = [];
jest.mock('@/lib/firebase', () => ({
  useBudgets: () => [{ id: '2026-09', plannedCents: { misc: 80000, food: 50000 } }],
  useCategories: () => mockCategories,
  useMonths: () => ({
    '2026-09': mockSummary({ misc: 90000, food: 40000 }),
    '2026-10': mockSummary({ misc: 85000, food: 40000 }),
    '2026-11': mockSummary({ misc: 98404, food: 45000 }),
  }),
  useRecurring: () => [],
  useGoals: () => [
    {
      id: 'g1',
      name: 'Trip',
      type: 'save',
      targetCents: 300000,
      targetDate: '2027-06',
      accountId: 'trip',
      monthlyCents: 10000,
    },
  ],
  useAccounts: () => [
    { id: 'trip', name: 'Trip', type: 'savings', openingBalanceCents: 0, openedOn: '2026-09-01' },
  ],
  useBalanceEntries: () => [],
  // Like the real listener: the new category shows up in the list right away.
  createCategory: jest.fn((_hid: string, input: { name: string; order: number }) => {
    mockCategories.push({
      id: 'pets',
      name: input.name,
      kind: 'expense',
      icon: 'circle',
      order: input.order,
    });
    return { id: 'pets', saved: Promise.resolve() };
  }),
  useCheckins: () => mockCheckins,
  useEntriesInMonth: () => mockNextEntries,
  createEntry: jest.fn(() => Promise.resolve()),
  updateEntry: jest.fn(() => Promise.resolve()),
  deleteEntry: jest.fn(() => Promise.resolve()),
  saveCheckin: jest.fn(() => Promise.resolve()),
  setGoalMonthly: jest.fn(() => Promise.resolve()),
  setGoalDate: jest.fn(() => Promise.resolve()),
  archiveCategory: jest.fn(() => Promise.resolve()),
  reportWriteError: () => () => undefined,
}));

async function openPlan() {
  await renderRouter(
    {
      _layout: () => <Stack />,
      index: () => <Text>Recap</Text>,
      'checkin/plan': PlanScreen,
      'checkin/done': () => <Text>Done screen</Text>,
    },
    { initialUrl: '/' },
  );
  await act(async () => router.push('/checkin/plan?month=2026-11'));
}

describe('Plan next month', () => {
  beforeEach(() => resetDialogs());
  beforeEach(() => {
    mockCheckins = [];
    mockNextEntries = [];
    mockCategories = startCategories();
    jest.clearAllMocks();
  });
  afterEach(() => jest.restoreAllMocks());

  it('copies the plan, suggests a raise, and saves the plan with the check-in', async () => {
    await openPlan();
    expect(screen.getByText('Plan December')).toBeTruthy();
    expect(
      screen.getByText('We copied November’s plan. Change any amount, or keep it as is.'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Misc plan for December').props.value).toBe('$800');
    expect(
      screen.getByText('Misc went over plan 3 months in a row. Raise it to $925?'),
    ).toBeTruthy();

    await fireEvent.press(screen.getByText('Raise to $925'));
    expect(screen.getByLabelText('Misc plan for December').props.value).toBe('$925');
    // The suggestion is done, so it goes away.
    expect(screen.queryByText('Raise to $925')).toBeNull();
    // Planned spending in all: $925 + $500 of categories and $100 for the Trip goal. With
    // $4,000 in, left over: $4,000 - $1,525.
    expect(screen.getByText('$1,525')).toBeTruthy();
    expect(screen.getByText('Spending categories')).toBeTruthy();
    expect(screen.getByText('$1,425')).toBeTruthy();
    // In the totals and as the title of the behind goals card.
    expect(screen.getAllByText('Savings goals')).toHaveLength(2);
    expect(screen.getByText('$100')).toBeTruthy();
    expect(screen.getByText('$4,000')).toBeTruthy();
    expect(screen.getByText('Left over')).toBeTruthy();
    expect(screen.getByText('$2,475')).toBeTruthy();

    await fireEvent.press(screen.getByText('Save December plan'));
    expect(saveCheckin).toHaveBeenCalledWith('h1', {
      month: '2026-11',
      plannedMonth: '2026-12',
      plannedCents: { misc: 92500, food: 50000 },
      memberId: 'u1',
    });
    expect(screen.getByText('Done screen')).toBeTruthy();
  });

  it('offers two ways on for a goal that fell short, and saves the pick with the plan', async () => {
    await openPlan();
    // $3,000 by Jun 2027: November needed $375 (Nov through Jun), nothing went in.
    expect(
      screen.getByText(/Trip: \$0 of \$375 added in November\. \$375 still to go\./),
    ).toBeTruthy();
    // November is over: no "I'll add the rest".
    expect(screen.queryByText(/I’ll add the rest/)).toBeNull();
    expect(screen.getByText('Keep $100 a month: ready May 2029')).toBeTruthy();
    await fireEvent.press(screen.getByText('Keep Jun 2027: $429 a month'));
    // The plan's savings goals line follows the pick.
    expect(screen.getByText('$429')).toBeTruthy();
    await fireEvent.press(screen.getByText('Save December plan'));
    expect(setGoalMonthly).toHaveBeenCalledWith('h1', 'g1', 42900);
    expect(setGoalDate).not.toHaveBeenCalled();
  });

  it('carries money left into the planned month only when asked', async () => {
    await openPlan();
    // November: $4,000 in, nothing out.
    expect(screen.getByText('Money left from November')).toBeTruthy();
    expect(screen.getByText('Left over')).toBeTruthy();
    expect(screen.getByText('$2,600')).toBeTruthy();
    await fireEvent.press(screen.getByText('Carry $4,000'));
    // It counts in what's left over, on its own line (never as income).
    expect(screen.getByText('Carried over from November')).toBeTruthy();
    expect(screen.getByText('$6,600')).toBeTruthy();
    await fireEvent.press(screen.getByText('Save December plan'));
    expect(createEntry).toHaveBeenCalledWith('h1', {
      type: 'carry_over',
      amountCents: 400000,
      date: '2026-12-01',
      memberId: 'u1',
    });
  });

  it('carries nothing when nothing is picked', async () => {
    await openPlan();
    await fireEvent.press(screen.getByText('Save December plan'));
    expect(createEntry).not.toHaveBeenCalled();
    expect(deleteEntry).not.toHaveBeenCalled();
  });

  it('takes money already carried off when asked', async () => {
    const carried = {
      id: 'c1',
      type: 'carry_over',
      amountCents: 30000,
      date: '2026-12-01',
      month: '2026-12',
    };
    mockNextEntries = [carried];
    await openPlan();
    expect(screen.getByText('You already carried $300 into December.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Don’t carry it'));
    await fireEvent.press(screen.getByText('Save December plan'));
    expect(deleteEntry).toHaveBeenCalledWith('h1', carried);
  });

  it('asks before Back drops changed amounts; YES saves and finishes', async () => {
    await openPlan();
    await fireEvent.changeText(screen.getByLabelText('Food plan for December'), '600');
    await fireEvent.press(screen.getByText('Back'));
    expect(shownDialogs().at(-1)?.title).toBe('Save the December plan?');
    await act(async () => pressDialogButton('YES'));
    expect(saveCheckin).toHaveBeenCalledWith(
      'h1',
      expect.objectContaining({ plannedCents: { misc: 80000, food: 60000 } }),
    );
    expect(screen.getByText('Done screen')).toBeTruthy();
  });

  it('NO drops the changes and goes back', async () => {
    await openPlan();
    await fireEvent.changeText(screen.getByLabelText('Food plan for December'), '600');
    await fireEvent.press(screen.getByText('Back'));
    await act(async () => pressDialogButton('NO'));
    expect(saveCheckin).not.toHaveBeenCalled();
    expect(screen.getByText('Recap')).toBeTruthy();
  });

  it('adds a category to the plan with "+ Add category"', async () => {
    await openPlan();
    await fireEvent.press(screen.getByText('+ Add category'));
    const names = screen.getAllByLabelText('Name');
    await fireEvent.changeText(names[names.length - 1], 'Pets');
    await fireEvent.press(screen.getByText('Add category'));
    expect(screen.getByLabelText('Pets plan for December')).toBeTruthy();
  });

  it('removes a category with the trash button after asking', async () => {
    await openPlan();
    await fireEvent.press(screen.getByLabelText('Remove Food'));
    expect(shownDialogs().at(-1)?.title).toBe('Remove Food?');
    await act(async () => pressDialogButton('Remove'));
    expect(archiveCategory).toHaveBeenCalledWith('h1', 'food');
    expect(screen.queryByLabelText('Food plan for December')).toBeNull();
    // The last category left has no trash button.
    expect(screen.queryByLabelText('Remove Misc')).toBeNull();
    await fireEvent.press(screen.getByText('Save December plan'));
    expect(saveCheckin).toHaveBeenCalledWith(
      'h1',
      expect.objectContaining({ plannedCents: { misc: 80000 } }),
    );
  });

  it('keeps the category when Cancel is tapped', async () => {
    await openPlan();
    await fireEvent.press(screen.getByLabelText('Remove Food'));
    await act(async () => pressDialogButton('Cancel'));
    expect(archiveCategory).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Food plan for December')).toBeTruthy();
  });

  it('goes back without asking when nothing changed', async () => {
    await openPlan();
    await fireEvent.press(screen.getByText('Back'));
    expect(shownDialogs()).toHaveLength(0);
    expect(screen.getByText('Recap')).toBeTruthy();
  });

  it('only saves the plan when the month was already checked in', async () => {
    mockCheckins = ['2026-11'];
    await openPlan();
    await fireEvent.press(screen.getByText('Save December plan'));
    expect(saveCheckin).toHaveBeenCalledWith('h1', expect.objectContaining({ month: null }));
  });
});
