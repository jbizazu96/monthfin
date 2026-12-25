import { formatMoney } from '@/lib/money';
import type { PurchasePlan } from '@/types';

import { previewLines, purchaseNumbers } from '../logic';

const car: PurchasePlan = {
  kind: 'car',
  priceCents: 1800000,
  pay: 'mix',
  downPaymentCents: 600000,
  rateBps: 690,
  termMonths: 48,
  runningCents: 6000,
};

describe('previewLines', () => {
  it('is empty without a price', () => {
    expect(previewLines({ ...car, priceCents: 0 }, '2027-06', '2026-12', true)).toEqual([]);
  });

  it('shows the down payment, the loan payment and running costs for a mix', () => {
    const payment = formatMoney(purchaseNumbers(car).paymentCents, { whole: true });
    const lines = previewLines(car, '2027-06', '2026-12', true);
    expect(lines.map((l) => l.kind)).toEqual(['save', 'loan', 'run']);
    // $6,000 from January through June: six months.
    expect(lines[0].text).toBe('Save the $6,000 down payment: about $1,000 a month');
    expect(lines[1].text).toBe(`Loan payment: ${payment} a month for 4 years`);
    expect(lines[2].text).toBe('Plus about $60 a month to run it');
  });

  it('saves the whole price for cash', () => {
    const lines = previewLines(
      { ...car, pay: 'cash', runningCents: 0 },
      '2027-06',
      '2026-12',
      false,
    );
    expect(lines).toEqual([{ kind: 'save', text: 'Set aside about $3,000 a month' }]);
  });

  it('counts from the start month', () => {
    // $18,000 from Apr through Jun 2027: three months.
    const lines = previewLines(
      { ...car, pay: 'cash', runningCents: 0 },
      '2027-06',
      '2026-12',
      false,
      '2027-04',
    );
    expect(lines).toEqual([{ kind: 'save', text: 'Set aside about $6,000 a month' }]);
  });

  it('asks for the rate before showing a loan payment', () => {
    const lines = previewLines(
      { ...car, pay: 'loan', runningCents: 0 },
      '2027-06',
      '2026-12',
      false,
    );
    expect(lines).toEqual([{ kind: 'rate', text: 'Type the rate to see the loan payment' }]);
  });
});
