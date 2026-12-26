import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { pressDialogButton, resetDialogs, shownDialogs } from '@/lib/dialog';
import { setDebtPayment, setGoalDate } from '@/lib/firebase';
import type { Account, Goal } from '@/types';

import { payOffGoalPlan } from '../goalPlan';
import { PayOffGoalCard } from '../PayOffGoalCard';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@/lib/firebase', () => ({
  setDebtPayment: jest.fn(() => Promise.resolve()),
  setGoalDate: jest.fn(() => Promise.resolve()),
  reportWriteError: () => () => undefined,
}));

const car: Account = {
  id: 'car',
  name: 'Car loan',
  type: 'debt',
  openingBalanceCents: 1_200_000,
  openedOn: '2026-12-01',
  interestRate: 7,
};
const goal: Goal = {
  id: 'g',
  name: 'Pay off Car loan',
  type: 'pay_off',
  targetCents: 1_200_000,
  targetDate: '2027-12',
  accountId: 'car',
};
const next = { dueDay: 25, nextDate: '2027-01-25' };

async function show(freeCents: number | null, setCents = 35_000) {
  const plan = payOffGoalPlan({
    balanceCents: 1_200_000,
    apr: 7,
    paceCents: 35_000,
    paceMonth: '2030-03',
    goalMonth: '2027-12',
    currentMonth: '2026-12',
    freeCents,
  });
  await render(
    <PayOffGoalCard
      hid="h"
      uid="u"
      account={car}
      goal={goal}
      plan={plan}
      paceKind="real"
      planName=""
      setCents={setCents}
      repeat={undefined}
      remind
      next={next}
      onDelete={jest.fn()}
    />,
  );
}

describe('PayOffGoalCard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetDialogs();
  });

  it('puts the goal next to the real pace and what the goal needs', async () => {
    await show(40_000);
    expect(screen.getByText('Your goal: debt-free by Dec 2027')).toBeTruthy();
    expect(
      screen.getByText(
        'You’ve paid about $350 a month lately. At that pace it’s paid off in Mar 2030, 27 months after your goal.',
      ),
    ).toBeTruthy();
    expect(screen.getByText('$1,039 a month')).toBeTruthy();
    expect(screen.getByText('$689 more than now')).toBeTruthy();
    expect(screen.getByText('about $968')).toBeTruthy();
    expect(screen.getByText(/more than the \$400 or so usually left/)).toBeTruthy();
  });

  it('sets the payment only after asking', async () => {
    await show(40_000);
    await fireEvent.press(screen.getByText('Pay $1,039 a month'));
    expect(shownDialogs().at(-1)?.title).toBe('Pay $1,039 a month on Car loan?');
    expect(setDebtPayment).not.toHaveBeenCalled();
    await act(async () => pressDialogButton('Change it'));
    expect(setDebtPayment).toHaveBeenCalledWith('h', car, 103_900, undefined, {
      uid: 'u',
      remind: true,
      next,
    });
  });

  it('offers a middle way that changes the payment and the goal', async () => {
    await show(40_000);
    await fireEvent.press(screen.getByText('Pay $750 a month · done May 2028'));
    await act(async () => pressDialogButton('Change it'));
    expect(setDebtPayment).toHaveBeenCalledWith('h', car, 75_000, undefined, expect.anything());
    expect(setGoalDate).toHaveBeenCalledWith('h', 'g', '2028-05');
  });

  it('moves the goal to the pace month, and Cancel changes nothing', async () => {
    await show(null);
    await fireEvent.press(screen.getByText('Move my goal to Mar 2030'));
    await act(async () => pressDialogButton('Cancel'));
    expect(setGoalDate).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Move my goal to Mar 2030'));
    await act(async () => pressDialogButton('Change it'));
    expect(setGoalDate).toHaveBeenCalledWith('h', 'g', '2030-03');
  });

  it('says the payment is already set when only the average lags', async () => {
    await show(40_000, 103_900);
    expect(
      screen.getByText(/Your payment is set to \$1,039 a month, enough for Dec 2027/),
    ).toBeTruthy();
    expect(screen.queryByText('Pay $1,039 a month')).toBeNull();
  });
});
