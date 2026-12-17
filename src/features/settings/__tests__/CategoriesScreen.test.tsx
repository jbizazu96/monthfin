import { fireEvent, screen } from '@testing-library/react-native';
import { Stack, router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { act } from 'react';
import { Alert, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { createCategory, saveCategories } from '@/lib/firebase';

import { CategoriesScreen } from '../CategoriesScreen';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@/lib/session', () => ({
  useHousehold: () => ({
    household: { id: 'h1', members: { u1: { name: 'Josue' } } },
    user: { uid: 'u1' },
    profile: { name: 'Josue' },
  }),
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
    await fireEvent.press(screen.getByLabelText('Car, Quick button'));
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Cars');
    await fireEvent.press(screen.getByText('Done'));
    expect(screen.getByText('Cars')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Home, Quick button'));
    await fireEvent.press(screen.getByText('Archive this category'));
    await fireEvent.press(screen.getByText('Save'));

    const changes = savedChanges();
    expect(changes.find((c) => c.id === 'car')).toMatchObject({ name: 'Cars', order: 1 });
    expect(changes.find((c) => c.id === 'home')).toMatchObject({ archived: true });
    expect(changes.find((c) => c.id === 'fun')).toMatchObject({ quick: true, order: 3 });
  });

  it('asks before Back drops changes; NO leaves without saving', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await open();
    await fireEvent.press(screen.getByLabelText('Move Fun up'));
    await fireEvent.press(screen.getByText('Profile'));
    expect(alert).toHaveBeenCalledWith(
      'Save your categories?',
      expect.any(String),
      expect.any(Array),
      expect.any(Object),
    );
    const buttons = alert.mock.calls[0][2] as { text: string; onPress: () => void }[];
    await act(async () => buttons.find((b) => b.text === 'NO')?.onPress());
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
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await open();
    await fireEvent.press(screen.getByText('Profile'));
    expect(alert).not.toHaveBeenCalled();
    expect(screen.getByText('Profile screen')).toBeTruthy();
  });
});
