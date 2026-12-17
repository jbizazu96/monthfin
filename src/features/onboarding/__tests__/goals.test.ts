import { goalSuggestions, SAVINGS_SUGGESTIONS } from '../goals';

const debts = [
  { key: 'car', name: 'Car loan', balanceCents: 1200000 },
  { key: 'card', name: 'Visa', balanceCents: 300000 },
];

describe('goalSuggestions', () => {
  it('offers paying off each debt first, then the savings goals', () => {
    const list = goalSuggestions(debts, []);
    expect(list.map((s) => s.name).slice(0, 3)).toEqual([
      'Pay off Car loan',
      'Pay off Visa',
      'Emergency fund',
    ]);
    expect(list).toHaveLength(2 + SAVINGS_SUGGESTIONS.length);
    expect(list[0]).toMatchObject({ kind: 'pay_off', debtKey: 'car' });
  });

  it('hides the ones already added', () => {
    const list = goalSuggestions(debts, [
      { name: 'Pay off Car loan', debtKey: 'car' },
      { name: ' vacation ' },
    ]);
    const names = list.map((s) => s.name);
    expect(names).not.toContain('Pay off Car loan');
    expect(names).not.toContain('Vacation');
    expect(names).toContain('Pay off Visa');
  });

  it('has no pay-off suggestions without debts', () => {
    expect(goalSuggestions([], []).every((s) => s.kind === 'save')).toBe(true);
  });
});
