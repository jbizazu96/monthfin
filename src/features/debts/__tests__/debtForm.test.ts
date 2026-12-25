import {
  debtSuggestions,
  EMPTY_DEBT_FORM,
  debtFormForEdit,
  debtFormFrom,
  openingForLeft,
  readDebtForm,
} from '../debtForm';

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
    const card = debtSuggestions().find((s) => s.name === 'Credit card')!;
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

  it('needs the payment and the rate too when every box is required (onboarding)', () => {
    const all = { requireAll: true };
    expect(readDebtForm({ ...filled, minPaymentCents: null }, all)).toEqual({
      error: 'Add the monthly payment.',
    });
    expect(readDebtForm({ ...filled, rate: ' ' }, all)).toEqual({
      error: 'Add the interest rate. Type 0 if there is none.',
    });
    expect(readDebtForm({ ...filled, rate: '0' }, all)).toMatchObject({
      debt: { interestRate: 0 },
    });
    expect(readDebtForm(filled, all)).toEqual(readDebtForm(filled));
  });
});

describe('editing a debt', () => {
  it('fills the form from the debt', () => {
    expect(
      debtFormForEdit(
        { name: 'Visa', type: 'credit_card', interestRate: 24 },
        50000,
        2500,
        '2026-12-20',
      ),
    ).toMatchObject({
      name: 'Visa',
      type: 'credit_card',
      balanceCents: 50000,
      minPaymentCents: 2500,
      rate: '24',
      nextDue: '2026-12-20',
    });
    expect(debtFormForEdit({ name: 'Car', type: 'savings' }, 0, 0, null)).toMatchObject({
      type: 'debt',
      rate: '',
      nextDue: null,
    });
  });

  it('moves the starting balance so "left to pay" matches', () => {
    expect(openingForLeft(100000, 70000, 80000)).toBe(110000);
    expect(openingForLeft(100000, 70000, 0)).toBe(30000);
    expect(openingForLeft(10000, 70000, 0)).toBeNull();
  });
});
