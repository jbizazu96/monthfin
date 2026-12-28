import {
  calculateLoan,
  extraLine,
  loanQuestions,
  loanType,
  mathLines,
  percentText,
  readLoanForm,
  termLabel,
  type LoanForm,
  type LoanInput,
} from '../logic';

const form = (changes: Partial<LoanForm>): LoanForm => ({
  kind: 'car',
  amountCents: 3000000,
  downCents: 500000,
  rate: '7',
  months: '60',
  taxCents: null,
  extraCents: null,
  ...changes,
});

function input(changes: Partial<LoanForm>): LoanInput {
  const result = readLoanForm(form(changes));
  if ('error' in result) throw new Error(result.error);
  return result.input;
}

describe('loanType', () => {
  it('finds a type, falling back to Other', () => {
    expect(loanType('home').label).toBe('Home');
    expect(loanType('boat' as never).kind).toBe('other');
  });
});

describe('termLabel', () => {
  it('reads months or whole years', () => {
    expect(termLabel(1)).toBe('1 month');
    expect(termLabel(60)).toBe('5 years');
    expect(termLabel(18)).toBe('18 months');
    expect(termLabel(12)).toBe('12 months');
    expect(termLabel(30)).toBe('30 months');
  });
});

describe('readLoanForm', () => {
  it('borrows the price minus the down payment', () => {
    expect(input({})).toEqual({
      kind: 'car',
      priceCents: 3000000,
      downCents: 500000,
      principalCents: 2500000,
      apr: 7,
      months: 60,
      taxCents: 0,
      extraCents: 0,
    });
  });

  it('ignores a down payment and tax where the type has none', () => {
    expect(input({ kind: 'personal', downCents: 100000, taxCents: 5000 })).toMatchObject({
      principalCents: 3000000,
      downCents: 0,
      taxCents: 0,
    });
    expect(input({ kind: 'home', taxCents: 40000, downCents: null })).toMatchObject({
      principalCents: 3000000,
      taxCents: 40000,
    });
  });

  it('accepts "6.5%" and 0%', () => {
    expect(input({ rate: '6.5%' }).apr).toBe(6.5);
    expect(input({ rate: '0' }).apr).toBe(0);
  });

  it('explains what is missing', () => {
    const error = (changes: Partial<LoanForm>) => {
      const result = readLoanForm(form(changes));
      return 'error' in result ? result.error : null;
    };
    expect(error({ amountCents: null })).toBe('Add the car price.');
    expect(error({ downCents: 3000000 })).toMatch(/nothing to borrow/);
    expect(error({ rate: '' })).toMatch(/interest rate/);
    expect(error({ rate: 'abc' })).toMatch(/interest rate/);
    expect(error({ rate: '101' })).toMatch(/interest rate/);
    expect(error({ months: '0' })).toMatch(/from 1 to 600/);
    expect(error({ months: '12.5' })).toMatch(/from 1 to 600/);
    expect(error({ months: '601' })).toMatch(/from 1 to 600/);
    const field = (changes: Partial<LoanForm>) => {
      const result = readLoanForm(form(changes));
      return 'field' in result ? result.field : null;
    };
    expect(field({ amountCents: null })).toBe('amount');
    expect(field({ downCents: 3000000 })).toBe('down');
    expect(field({ rate: '' })).toBe('rate');
    expect(field({ months: '0' })).toBe('months');
  });
});

describe('calculateLoan', () => {
  it('adds home tax and insurance to the monthly total', () => {
    const result = calculateLoan(input({ kind: 'home', taxCents: 40000 }));
    expect(result.monthlyTotalCents).toBe(result.plan.paymentCents + 40000);
    expect(result.extra).toBeNull();
  });
});

describe('mathLines', () => {
  it('shows each step with the real numbers', () => {
    expect(mathLines(calculateLoan(input({})))).toEqual([
      { label: 'Amount borrowed', value: '$30,000.00 − $5,000.00 down = $25,000.00' },
      { label: 'Monthly rate (r)', value: '7% ÷ 12 = 0.5833%' },
      { label: 'Monthly payment', value: '$25,000.00 × r ÷ (1 − (1 + r)^−60) = $495.03' },
      { label: 'First payment', value: '$145.83 interest, $349.20 paid down' },
      expect.objectContaining({ label: 'Total paid' }),
      expect.objectContaining({ label: 'Total interest' }),
    ]);
  });

  it('is a simple split with no interest and no down payment', () => {
    const lines = mathLines(calculateLoan(input({ kind: 'personal', rate: '0', months: '12' })));
    expect(lines[0]).toEqual({ label: 'Monthly payment', value: '$30,000.00 ÷ 12 = $2,500.00' });
    expect(lines.map((l) => l.label)).not.toContain('Amount borrowed');
  });
});

describe('extraLine', () => {
  it('says how much paying more saves', () => {
    const line = extraLine(calculateLoan(input({ extraCents: 10000 })));
    expect(line).toMatch(/^Paying \$100 more each month: paid off \d+ months sooner/);
    expect(line).toMatch(/less interest\.$/);
  });

  it('is null without an extra amount', () => {
    expect(extraLine(calculateLoan(input({})))).toBeNull();
  });
});

describe('percentText', () => {
  it('trims to 4 decimals', () => {
    expect(percentText(0.541666)).toBe('0.5417%');
    expect(percentText(0.5)).toBe('0.5%');
  });
});

describe('loanQuestions', () => {
  it('asks general questions until a loan is calculated', () => {
    expect(loanQuestions(null, null)).toEqual(
      expect.arrayContaining([
        'How big a monthly loan payment can I afford?',
        'How does interest on a loan work?',
        'Should I save up first or take a loan?',
      ]),
    );
    expect(loanQuestions('car', null)[1]).toBe('What’s a good interest rate for a car loan?');
  });

  it('carries the loan once it is calculated', () => {
    const result = calculateLoan({
      kind: 'car',
      priceCents: 3_000_000,
      downCents: 500_000,
      principalCents: 2_500_000,
      apr: 7,
      months: 60,
      taxCents: 0,
      extraCents: 0,
    });
    expect(loanQuestions('car', result)).toEqual(
      expect.arrayContaining([
        'I’m looking at a car loan of $25,000 at 7% for 60 months: $495 a month. Can I afford it?',
        'How much would I save by paying extra on a car loan of $25,000?',
        'Is a shorter loan better than 60 months for a car loan?',
      ]),
    );
  });
});
