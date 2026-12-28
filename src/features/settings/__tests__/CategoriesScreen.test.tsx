import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Stack, router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { act } from 'react';
import { Text } from 'react-native';

import { pressDialogButton, resetDialogs, shownDialogs } from '@/lib/dialog';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { categoryUsage, createCategory, deleteCategory, saveCategories } from '@/lib/firebase';

import { CategoriesScreen } from '../CategoriesScreen';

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
jest.mock('@/features/home/CountUpMoney', () => ({
  CountUpMoney: jest.requireActual('@/components/Money').Money,
}));
jest.mock('@/lib/hooks/useToday', () => ({ useToday: () => '2026-12-03' }));

const mockCategory = (id: string, order: number, extra: object = {}) => ({
  id,
  name: id[0].toUpperCase() + id.slice(1),
  kind: 'expense',
  icon: 'circle',
  order,
  quick: order < 4,
  archived: false,
  ...extra,
});

jest.mock('@/lib/firebase', () => ({
  useAllCategories: () => [
    mockCategory('food', 0),
    mockCategory('car', 1),
    mockCategory('home', 2),
    mockCategory('kids', 3),
    mockCategory('fun', 4),
    mockCategory('salary', 0, { kind: 'income' }),
    mockCategory('old', 1000, { archived: true }),
  ],
  useBudgets: () => [{ id: '2026-12', plannedCents: { food: 50000, car: 30000, old: 9900 } }],
  useCategories: () => [],
  createCategory: jest.fn(() => ({ id: 'side', saved: Promise.resolve() })),
  saveCategories: jest.fn(() => Promise.resolve()),
  categoryUsage: jest.fn(() => Promise.resolve({ entries: 0, bills: 0 })),
  deleteCategory: jest.fn(() => Promise.resolve()),
  reportWriteError: () => () => undefined,
}));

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
      'settings/categories': CategoriesScreen,
    },
    { initialUrl: '/' },
  );
  await act(async () => router.push('/settings/categories'));
}

type Change = { id: string; order: number; quick: boolean; archived: boolean; name: string };
const savedChanges = () => (saveCategories as jest.Mock).mock.calls[0][1] as Change[];

describe('Categories and budgets', () => {
  beforeEach(() => resetDialogs());
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it('moves a category up, so it becomes a quick button, and saves the order and plan', async () => {
    await open();
    expect(screen.getByLabelText('Food plan per month').props.value).toBe('$500');
    await fireEvent.press(screen.getByLabelText('Move Fun up'));
    await fireEvent.changeText(screen.getByLabelText('Car plan per month'), '350');
    await fireEvent.press(screen.getByText('Save'));

    const changes = savedChanges();
    const fun = changes.find((c) => c.id === 'fun');
    const kids = changes.find((c) => c.id === 'kids');
    expect(fun).toMatchObject({ order: 3, quick: true, archived: false });
    expect(kids).toMatchObject({ order: 4, quick: false });
    expect(changes.find((c) => c.id === 'old')).toMatchObject({ archived: true, order: 1000 });
    // The plan keeps only active spending categories.
    expect(saveCategories).toHaveBeenCalledWith('h1', expect.any(Array), '2026-12', {
      food: 50000,
      car: 35000,
    });
    expect(screen.getByText('Profile screen')).toBeTruthy();
  });

  it('renames and archives through the popup', async () => {
    await open();
    await fireEvent.press(screen.getByLabelText('Car'));
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Cars');
    await fireEvent.press(screen.getByText('Done'));
    expect(screen.getByText('Cars')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Home'));
    await fireEvent.press(screen.getByText('Archive this category'));
    await fireEvent.press(screen.getByText('Save'));

    const changes = savedChanges();
    expect(changes.find((c) => c.id === 'car')).toMatchObject({ name: 'Cars', order: 1 });
    expect(changes.find((c) => c.id === 'home')).toMatchObject({ archived: true });
    expect(changes.find((c) => c.id === 'fun')).toMatchObject({ quick: true, order: 3 });
  });

  it('asks before Back drops changes; NO leaves without saving', async () => {
    await open();
    await fireEvent.press(screen.getByLabelText('Move Fun up'));
    await fireEvent.press(screen.getByText('Profile'));
    expect(shownDialogs().at(-1)?.title).toBe('Save your categories?');
    await act(async () => pressDialogButton('NO'));
    expect(saveCategories).not.toHaveBeenCalled();
    expect(screen.getByText('Profile screen')).toBeTruthy();
  });

  it('adds an income category', async () => {
    await open();
    await fireEvent.press(screen.getByText('+ Add income category'));
    expect(screen.getByText('New income category')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Side job');
    await fireEvent.press(screen.getByText('Add category'));
    expect(createCategory).toHaveBeenCalledWith('h1', {
      name: 'Side job',
      kind: 'income',
      order: expect.any(Number),
    });
  });

  it('leaves without asking when nothing changed', async () => {
    await open();
    await fireEvent.press(screen.getByText('Profile'));
    expect(shownDialogs()).toHaveLength(0);
    expect(screen.getByText('Profile screen')).toBeTruthy();
  });

  it('deletes an unused category after asking, without a Save question', async () => {
    await open();
    await fireEvent.press(screen.getByLabelText('Fun'));
    await fireEvent.press(screen.getByText('Delete this category'));
    expect(shownDialogs().at(-1)).toMatchObject({
      title: 'Delete Fun?',
      message: 'Nothing uses it. This can’t be undone.',
    });
    await act(async () => pressDialogButton('Delete'));
    // The delete waits for the popup to close (iPhone froze otherwise).
    await waitFor(() => expect(deleteCategory).toHaveBeenCalledWith('h1', 'fun', null));
    expect(screen.queryByText('Fun')).toBeNull();

    await fireEvent.press(screen.getByText('Profile'));
    expect(shownDialogs()).toHaveLength(1);
    expect(screen.getByText('Profile screen')).toBeTruthy();
  });

  it('moves a used category’s entries, bills and plan to the one picked', async () => {
    (categoryUsage as jest.Mock).mockResolvedValueOnce({ entries: 3, bills: 1 });
    await open();
    await fireEvent.press(screen.getByLabelText('Car'));
    await fireEvent.press(screen.getByText('Delete this category'));
    expect(screen.getByText('Move its entries to')).toBeTruthy();
    expect(
      screen.getByText(
        'Car has 3 entries and 1 repeating bill. Pick a category to move it all to; its monthly plan goes there too.',
      ),
    ).toBeTruthy();
    // The list in the popup (the screen's own Food row is behind it).
    await fireEvent.press(screen.getAllByLabelText('Food').at(-1)!);
    expect(shownDialogs().at(-1)?.message).toBe(
      '3 entries and 1 repeating bill will move to Food, past months included, and its monthly plan will be added there too. This can’t be undone.',
    );
    await act(async () => pressDialogButton('Delete'));
    // The delete waits for the popup to close (iPhone froze otherwise).
    await waitFor(() => expect(deleteCategory).toHaveBeenCalledWith('h1', 'car', 'food'));
    // Food's plan now holds Car's: $500 + $300.
    expect(screen.getByText('$800')).toBeTruthy();
  });

  it('keeps the last category of a kind', async () => {
    await open();
    await fireEvent.press(screen.getByLabelText('Salary'));
    await fireEvent.press(screen.getByText('Delete this category'));
    expect(shownDialogs().at(-1)?.title).toBe('Keep at least one income category');
    expect(deleteCategory).not.toHaveBeenCalled();
  });

  it('deletes an archived category from its row', async () => {
    await open();
    await fireEvent.press(screen.getByText('Show archived categories (1)'));
    await fireEvent.press(screen.getByLabelText('Delete'));
    expect(shownDialogs().at(-1)?.title).toBe('Delete Old?');
    await act(async () => pressDialogButton('Delete'));
    // The delete waits for the popup to close (iPhone froze otherwise).
    await waitFor(() => expect(deleteCategory).toHaveBeenCalledWith('h1', 'old', null));
  });
});
