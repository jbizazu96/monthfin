import { DEBT_SUGGESTIONS, EMPTY_DEBT_FORM, debtFormFrom, readDebtForm } from '../debtForm';

const filled = {
  ...EMPTY_DEBT_FORM,
  name: ' Car loan ',
  balanceCents: 1200000,
  minPaymentCents: 35000,
  rate: '6.5%',
  nextDue: '2026-12-27',
};

describe('debt form', () => {
  it('starts blank or from a suggestion', () => {
    expect(debtFormFrom()).toBe(EMPTY_DEBT_FORM);
    const card = DEBT_SUGGESTIONS.find((s) => s.name === 'Credit card')!;
    expect(debtFormFrom(card)).toMatchObject({
      name: 'Credit card',
      type: 'credit_card',
      examples: card.examples,
    });
  });

  it('reads a filled-in form', () => {
    expect(readDebtForm(filled)).toEqual({
      debt: {
        name: 'Car loan',
        type: 'debt',
        balanceCents: 1200000,
        minPaymentCents: 35000,
        interestRate: 6.5,
        dueDay: 27,
        nextDue: '2026-12-27',
      },
    });
    const noExtras = readDebtForm({ ...filled, rate: ' ', minPaymentCents: null });
    expect(noExtras).toMatchObject({ debt: { interestRate: undefined, minPaymentCents: 0 } });
  });

  it('says what to fix', () => {
    expect(readDebtForm({ ...filled, name: ' ' })).toEqual({
      error: 'Give this debt a name, like “Car loan”.',
    });
    expect(readDebtForm({ ...filled, balanceCents: null })).toEqual({
      error: 'Add how much is left to pay.',
    });
    expect(readDebtForm({ ...filled, rate: 'abc' })).toEqual({
      error: 'Interest should be a percent between 0 and 100, like 4.9.',
    });
    expect(readDebtForm({ ...filled, rate: '120' })).toHaveProperty('error');
    expect(readDebtForm({ ...filled, nextDue: null })).toEqual({
      error: 'Pick the next due date on the calendar.',
    });
  });
});
