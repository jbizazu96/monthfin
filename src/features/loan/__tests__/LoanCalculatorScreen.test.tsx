import { fireEvent, render, screen } from '@testing-library/react-native';

import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LoanCalculatorScreen } from '../LoanCalculatorScreen';

// The app provides screen edges at startup; tests give a plain phone-sized screen.
const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
const open = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <LoanCalculatorScreen />
    </SafeAreaProvider>,
  );

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
/** Nothing is picked at first: tap one of the type tiles. */
const pickType = async (_from: string, to: string) => {
  await fireEvent.press(screen.getByLabelText(to));
};

// The animated parts (tiles, gradient, count-up, slide-ins) need the animation library, which
// can't run in tests: plain stand-ins that behave the same.
jest.mock('@/features/add/PickTiles', () => {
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
        <Pressable key={tile.id} accessibilityLabel={tile.label} onPress={() => onPick(tile.id)}>
          <Text>{tile.label}</Text>
        </Pressable>
      )),
  };
});
jest.mock('@/features/home/Rise', () => ({
  Rise: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/features/home/HeroGradient', () => ({ HeroGradient: () => null }));
jest.mock('@/features/purchase/WashBackdrop', () => ({ WashBackdrop: () => null }));
jest.mock('@/features/home/CountUpMoney', () => ({
  CountUpMoney: jest.requireActual('@/components/Money').Money,
}));

// The floating Ask Coach button reads the app settings from Firestore; not part of these tests.
jest.mock('@/features/coach/AskCoachButton', () => ({ AskCoachButton: () => null }));
// The glass switch's animation library can't run in tests; the plain switch behaves the same.
jest.mock('@/components/GlassSwitch', () => ({
  GlassSwitch: jest.requireActual('@/components/SegmentedControl').SegmentedControl,
}));

jest.mock('expo-router', () => ({
  router: { back: jest.fn() },
  useIsFocused: () => true,
  // Screen listens for coming back (to show the page from the top); nothing to hear here.
  useNavigation: () => ({ addListener: () => () => {}, getParent: () => undefined }),
}));

describe('Loan calculator', () => {
  it('works out a car loan and shows the math', async () => {
    await open();
    await pickType('none picked', 'Car');
    await fireEvent.changeText(screen.getByLabelText('Car price'), '30000');
    await fireEvent.changeText(screen.getByLabelText('Down payment'), '5000');
    await fireEvent.changeText(screen.getByLabelText('Interest rate (APR %)'), '7');
    // No length is picked for them.
    await fireEvent.press(screen.getByText('Calculate'));
    expect(screen.getByText('Add how many monthly payments, from 1 to 600.')).toBeTruthy();
    await fireEvent.press(screen.getByText('5 years'));
    await fireEvent.press(screen.getByText('Calculate'));
    expect(screen.getByText('$495.03')).toBeTruthy();
    expect(screen.getByText('$30,000.00 − $5,000.00 down = $25,000.00')).toBeTruthy();
    expect(screen.getByText('7% ÷ 12 = 0.5833%')).toBeTruthy();
    expect(screen.getByText('Your car loan')).toBeTruthy();
  });

  it('says what is missing, and clears an old answer when something changes', async () => {
    await open();
    // Only the type box shows until a type is picked.
    expect(screen.queryByLabelText('Car price')).toBeNull();
    await fireEvent.press(screen.getByText('Calculate'));
    expect(screen.getByText('Pick the type of loan.')).toBeTruthy();
    await pickType('none picked', 'Car');
    await fireEvent.press(screen.getByText('Calculate'));
    expect(screen.getByText('Add the car price.')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Car price'), '12000');
    await fireEvent.changeText(screen.getByLabelText('Interest rate (APR %)'), '0');
    await fireEvent.press(screen.getByText('3 years'));
    await fireEvent.press(screen.getByText('Calculate'));
    expect(screen.getByText('$333.33')).toBeTruthy();

    // Done closes the popup and leaves the form as it was.
    await fireEvent.press(screen.getByText('Done'));
    expect(screen.queryByText('$333.33')).toBeNull();
    expect(screen.getByLabelText('Car price').props.value).toBe('$12,000');
  });

  it('home loans ask for tax and insurance and add it to the payment', async () => {
    await open();
    await pickType('none picked', 'Home');
    expect(screen.getByLabelText('Number of monthly payments').props.value).toBe('');
    await fireEvent.press(screen.getByText('30 years'));
    await fireEvent.changeText(screen.getByLabelText('Home price'), '300000');
    await fireEvent.changeText(screen.getByLabelText('Interest rate (APR %)'), '6.5');
    await fireEvent.changeText(
      screen.getByLabelText('Property tax and insurance per month'),
      '400',
    );
    await fireEvent.press(screen.getByText('Calculate'));
    // $1,896.20 loan payment + $400.00.
    expect(screen.getByText('$2,296.20')).toBeTruthy();
    expect(screen.getByText('Loan $1,896.20 + $400.00 tax and insurance')).toBeTruthy();
  });

  it('starts every field empty when the loan type changes', async () => {
    await open();
    await pickType('none picked', 'Car');
    await fireEvent.changeText(screen.getByLabelText('Car price'), '30000');
    await fireEvent.changeText(screen.getByLabelText('Down payment'), '5000');
    await fireEvent.changeText(screen.getByLabelText('Interest rate (APR %)'), '7');
    await fireEvent.changeText(screen.getByLabelText('Extra each month'), '100');
    await fireEvent.press(screen.getByText('5 years'));
    await fireEvent.press(screen.getByText('Calculate'));
    await fireEvent.press(screen.getByText('Done'));
    await pickType('Car', 'Home');
    expect(screen.getByLabelText('Home price').props.value).toBe('');
    expect(screen.getByLabelText('Down payment').props.value).toBe('');
    expect(screen.getByLabelText('Interest rate (APR %)').props.value).toBe('');
    expect(screen.getByLabelText('Extra each month').props.value).toBe('');
    expect(screen.getByLabelText('Number of monthly payments').props.value).toBe('');
  });
});
