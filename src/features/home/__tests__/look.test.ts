import { goalChip, greeting, heroBar, rotatingQuestion, todayLine, todayTotals } from '../logic';

describe('greeting', () => {
  it('follows the time of day', () => {
    expect(greeting(8)).toBe('Good morning');
    expect(greeting(14)).toBe('Good afternoon');
    expect(greeting(20)).toBe('Good evening');
  });
});

describe('heroBar', () => {
  it('counts money carried over as money to use, not income', () => {
    const bar = heroBar(150000, 103800, 30000);
    expect(bar.share).toBeCloseTo(103800 / 180000);
    expect(bar).toMatchObject({
      over: false,
      line: '$1,038 of $1,800 used, with $300 carried over',
    });
  });
  it('shows how much of the income is used', () => {
    expect(heroBar(150000, 103800)).toEqual({
      share: 0.692,
      over: false,
      line: '$1,038 of $1,500 income used',
    });
  });
  it('turns red when more went out than came in', () => {
    expect(heroBar(58700, 103800)).toEqual({
      share: 1,
      over: true,
      line: '$451 more than came in',
    });
    expect(heroBar(0, 2000)).toMatchObject({ over: true, line: '$20 more than came in' });
  });
  it('has no line before anything comes in', () => {
    expect(heroBar(0, 0)).toEqual({ share: 0, over: false, line: null });
  });
});

describe('todayTotals and todayLine', () => {
  it('adds money out and money in', () => {
    const totals = todayTotals([
      { type: 'expense', amountCents: 50000 },
      { type: 'debt_payment', amountCents: 15000 },
      { type: 'income', amountCents: 45000 },
      { type: 'savings_deposit', amountCents: 58824 },
      { type: 'new_debt', amountCents: 100000 },
      { type: 'adjustment', amountCents: -100 },
    ]);
    expect(totals).toEqual({ outCents: 65000, savedCents: 58824, inCents: 45000 });
    expect(todayLine(totals)).toBe('$650 out · $588 saved · $450 in');
  });
  it('leaves out the side with nothing', () => {
    const none = { outCents: 0, savedCents: 0, inCents: 0 };
    expect(todayLine({ ...none, outCents: 1200 })).toBe('$12 out');
    expect(todayLine({ ...none, inCents: 1200 })).toBe('$12 in');
    expect(todayLine(none)).toBeNull();
  });
});

describe('goalChip', () => {
  it('says how much of this month is in', () => {
    const due = { reached: false, onTrack: true, paceCents: 63700, plannedCents: 63700 };
    expect(
      goalChip(
        { type: 'save' },
        { ...due, progress: { month: '2026-12', addedCents: 30000, dueCents: 63700 } },
      ),
    ).toEqual({ tone: 'good', text: '$300 of $637 added in December' });
  });
  const status = { reached: false, onTrack: true, paceCents: 10000, plannedCents: 10000 };
  it('says reached or on track in green', () => {
    expect(goalChip({ type: 'save' }, { ...status, reached: true })).toEqual({
      tone: 'good',
      text: 'Reached',
    });
    expect(goalChip({ type: 'save' }, status)).toEqual({ tone: 'good', text: 'On track' });
  });
  it('says how much more a month a savings goal needs', () => {
    expect(goalChip({ type: 'save' }, { ...status, onTrack: false, paceCents: 18000 })).toEqual({
      tone: 'warn',
      text: 'Needs $80 more a month',
    });
  });
  it('says when a debt behind its goal is really done', () => {
    expect(
      goalChip({ type: 'pay_off' }, { ...status, onTrack: false, freeMonth: '2030-03' }),
    ).toEqual({ tone: 'warn', text: 'Behind · done Mar 2030' });
  });
  it('says behind for a pay-off goal', () => {
    expect(goalChip({ type: 'pay_off' }, { ...status, onTrack: false })).toEqual({
      tone: 'warn',
      text: 'Behind',
    });
  });
});

describe('rotatingQuestion', () => {
  it('goes round the list', () => {
    expect(rotatingQuestion(['a', 'b', 'c'], 0)).toBe('a');
    expect(rotatingQuestion(['a', 'b', 'c'], 4)).toBe('b');
    expect(rotatingQuestion(['a', 'b'], -1)).toBe('b');
    expect(rotatingQuestion([], 3)).toBeNull();
  });
});
