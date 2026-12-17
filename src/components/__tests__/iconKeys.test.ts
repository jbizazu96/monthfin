import { colorKeyFor, COLOR_KEYS, iconKeyFor } from '../iconKeys';

describe('iconKeyFor', () => {
  it('uses the icon saved on the category', () => {
    expect(iconKeyFor({ icon: 'shopping-cart', name: 'Food', type: 'expense' })).toBe(
      'shopping-cart',
    );
  });

  it.each([
    ['Pets', 'paw-print'],
    ['Gym', 'dumbbell'],
    ['Childcare', 'baby'],
    ['Kids school', 'graduation-cap'],
    ['Netflix', 'tv'],
    ['Car insurance', 'car'],
    ['Home insurance', 'shield'],
    ['Coffee', 'coffee'],
    ['Haircut', 'receipt'],
    ['Hair', 'scissors'],
    ['Credit card', 'credit-card'],
    ['Student loan', 'graduation-cap'],
    ['Miscellaneous', 'shapes'],
    ['Paycheck', 'briefcase'],
  ])('guesses from the name of a category people added: %s', (name, key) => {
    expect(iconKeyFor({ icon: 'circle', name, type: 'expense' })).toBe(key);
  });

  it('does not match words inside other words ("card" is not "car")', () => {
    expect(iconKeyFor({ name: 'Visa card', type: 'debt_payment' })).toBe('credit-card');
    expect(iconKeyFor({ name: 'Scarf', type: 'expense' })).toBe('receipt');
  });

  it('falls back to the account type, then the kind of entry', () => {
    expect(iconKeyFor({ name: 'Visa', type: 'debt_payment', accountType: 'credit_card' })).toBe(
      'credit-card',
    );
    expect(iconKeyFor({ name: 'Emergency', type: 'savings_deposit', accountType: 'savings' })).toBe(
      'piggy-bank',
    );
    expect(iconKeyFor({ name: 'Toyota', type: 'debt_payment', accountType: 'debt' })).toBe(
      'landmark',
    );
    expect(iconKeyFor({ type: 'income' })).toBe('wallet');
    expect(iconKeyFor({ type: 'savings_withdrawal' })).toBe('piggy-bank');
    expect(iconKeyFor({ type: 'new_debt' })).toBe('landmark');
    expect(iconKeyFor({ type: 'expense' })).toBe('receipt');
    expect(iconKeyFor({ type: 'adjustment', name: '  ' })).toBe('receipt');
  });
});

describe('colorKeyFor', () => {
  it('gives each default category its own color', () => {
    const defaults = ['house', 'shopping-cart', 'plug', 'car', 'utensils', 'shapes'].map((icon) =>
      colorKeyFor({ icon, type: 'expense' }),
    );
    expect(new Set(defaults).size).toBe(defaults.length);
  });
  it('keeps the same color for the same category every time', () => {
    const a = colorKeyFor({ icon: 'circle', name: 'Lottery', type: 'expense' });
    expect(colorKeyFor({ icon: 'circle', name: ' lottery ', type: 'expense' })).toBe(a);
    expect(COLOR_KEYS).toContain(a);
  });
  it('colors by icon for guessed categories and by type without a name', () => {
    expect(colorKeyFor({ icon: 'circle', name: 'Pets', type: 'expense' })).toBe('olive');
    expect(colorKeyFor({ type: 'expense' })).toBe('amber');
  });
});
