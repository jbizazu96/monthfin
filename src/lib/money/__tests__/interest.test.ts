import {
  balanceWithInterest,
  interestEntryId,
  isAutoInterest,
  lastDayOf,
  missingInterest,
} from '../interest';

// Josue's car loan: $10,162.24 at 4.45%, $619 a month.
const car = {
  id: 'car',
  type: 'debt' as const,
  openingBalanceCents: 1_016_224,
  openedOn: '2026-12-01',
  interestRate: 4.45,
};

describe('missingInterest', () => {
  it('adds each finished month once, from the balance when it started', () => {
    const payment = {
      id: 'p1',
      type: 'debt_payment' as const,
      amountCents: 61_900,
      accountId: 'car',
      date: '2026-12-20',
    };
    const out = missingInterest(car, [payment], '2027-02-10');
    // December: $10,162.24 x 4.45% / 12 = $37.68. January starts after December's payment
    // and interest: $9,580.92 -> $35.53. February isn't over yet.
    expect(out).toEqual([
      { id: 'interest-car-2026-12', month: '2026-12', date: '2026-12-31', amountCents: 3768 },
      { id: 'interest-car-2027-01', month: '2027-01', date: '2027-01-31', amountCents: 3553 },
    ]);
    // Already added: nothing again (another phone, or the next sync).
    const saved = out.map((i) => ({ ...i, type: 'adjustment' as const, accountId: 'car' }));
    expect(missingInterest(car, [payment, ...saved], '2027-02-10')).toEqual([]);
    expect(balanceWithInterest(car, [payment], '2027-02-10')).toBe(1_016_224 - 61_900 + 7321);
  });

  it('counts only the days it had the debt in its first month', () => {
    // Added on Dec 20: 12 of December's 31 days.
    const out = missingInterest({ ...car, openedOn: '2026-12-20' }, [], '2027-01-05');
    expect(out[0].amountCents).toBe(Math.round(((1_016_224 * 4.45) / 100 / 12) * (12 / 31)));
  });

  it('adds nothing without a rate, for savings, at $0, or before the feature', () => {
    expect(missingInterest({ ...car, interestRate: undefined }, [], '2027-03-01')).toEqual([]);
    expect(missingInterest({ ...car, interestRate: 0 }, [], '2027-03-01')).toEqual([]);
    expect(missingInterest({ ...car, type: 'savings' }, [], '2027-03-01')).toEqual([]);
    expect(missingInterest({ ...car, openingBalanceCents: 0 }, [], '2027-03-01')).toEqual([]);
    // A few cents left: the interest rounds to $0, so nothing is added.
    expect(missingInterest({ ...car, openingBalanceCents: 5 }, [], '2027-01-05')).toEqual([]);
    // Opened in 2025: interest starts with December 2026 only.
    const old = missingInterest({ ...car, openedOn: '2025-03-10' }, [], '2027-01-02');
    expect(old.map((i) => i.month)).toEqual(['2026-12']);
    // No opening day: nothing has finished yet.
    expect(missingInterest({ ...car, openedOn: undefined }, [], '2027-01-02')).toEqual([]);
  });

  it('fills in at most 24 months', () => {
    expect(missingInterest(car, [], '2030-06-01')).toHaveLength(24);
  });

  it('adds nothing to a month that ended paid off', () => {
    const paid = {
      id: 'p',
      type: 'debt_payment' as const,
      amountCents: 1_016_224,
      accountId: 'car',
      date: '2026-12-02',
    };
    expect(missingInterest(car, [paid], '2027-02-01')).toEqual([]);
  });
});

describe('ids and dates', () => {
  it('names and recognizes interest MonthFin added', () => {
    expect(interestEntryId('car', '2026-12')).toBe('interest-car-2026-12');
    expect(isAutoInterest({ id: 'interest-car-2026-12' })).toBe(true);
    expect(isAutoInterest({ id: 'abc' })).toBe(false);
    expect(lastDayOf('2027-02')).toBe('2027-02-28');
    expect(lastDayOf('2028-02')).toBe('2028-02-29');
  });
});
