import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { updateHouseholdPlan } from '@/lib/firebase';

import { PlanSheet } from '../PlanSheet';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@/lib/firebase', () => ({
  updateHouseholdPlan: jest.fn(() => Promise.resolve()),
  reportWriteError: () => () => undefined,
}));

const update = updateHouseholdPlan as jest.Mock;
const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

async function open(needsCouple: boolean) {
  const onClose = jest.fn();
  const onNeedsCouple = jest.fn();
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <PlanSheet
        visible
        onClose={onClose}
        householdId="h1"
        current="solo"
        people={1}
        needsCouple={needsCouple}
        onNeedsCouple={onNeedsCouple}
      />
    </SafeAreaProvider>,
  );
  return { onClose, onNeedsCouple };
}

describe('Change plan', () => {
  beforeEach(() => jest.clearAllMocks());

  it('opens the Couple plans instead of switching when Couple isn’t paid for', async () => {
    const { onClose, onNeedsCouple } = await open(true);
    await fireEvent.press(screen.getByText('Couple'));
    expect(screen.getByText(/Budgeting together comes with MonthFin Pro Couple/)).toBeTruthy();
    await fireEvent.press(screen.getByText('See Pro Couple'));
    expect(onNeedsCouple).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('switches right away when Couple is already paid for', async () => {
    const { onNeedsCouple } = await open(false);
    await fireEvent.press(screen.getByText('Couple'));
    await fireEvent.press(screen.getByText('Switch to Couple'));
    expect(update).toHaveBeenCalledWith('h1', 'couple');
    expect(onNeedsCouple).not.toHaveBeenCalled();
  });
});
