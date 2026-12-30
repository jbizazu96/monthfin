import {
  amountTextToCents,
  centsToInput,
  groupAmountText,
  formatMoney,
  parseAmountInput,
  pressAmountKey,
  pressCentsKey,
  setMoneyLanguage,
  plainAmountText,
  amountBoxText,
  decimalMark,
  amountTypedText,
  progressPercent,
} from '../format';

describe('formatMoney', () => {
  it('formats cents as dollars', () => {
    expect(formatMoney(141280)).toBe('$1,412.80');
    expect(formatMoney(0)).toBe('$0.00');
    expect(formatMoney(-8640)).toBe('-$86.40');
  });

  it('drops cents when whole is set, rounding to the nearest dollar', () => {
    expect(formatMoney(141280, { whole: true })).toBe('$1,413');
    expect(formatMoney(3855367, { whole: true })).toBe('$38,554');
  });

  it('never shows a negative zero', () => {
    expect(formatMoney(-40, { whole: true })).toBe('$0');
    expect(formatMoney(-0.4)).toBe('$0.00');
  });

  it('adds a plus sign when asked', () => {
    expect(formatMoney(31000, { signed: true, whole: true })).toBe('+$310');
    expect(formatMoney(-31000, { signed: true, whole: true })).toBe('-$310');
    expect(formatMoney(0, { signed: true })).toBe('$0.00');
  });
});

describe('parseAmountInput', () => {
  it.each([
    ['24.50', 2450],
    ['24.5', 2450],
    ['$1,234.56', 123456],
    ['20', 2000],
    ['0.99', 99],
    ['.5', 50],
    ['7.', 700],
    ['007', 700],
    [' 15 ', 1500],
    ['999999999.99', 99999999999],
  ])('parses %s', (text, cents) => {
    expect(parseAmountInput(text)).toBe(cents);
  });

  it.each(['', '.', 'abc', '1.234', '-5', '1.2.3', '1000000000'])('rejects %p', (text) => {
    expect(parseAmountInput(text)).toBeNull();
  });
});

describe('centsToInput', () => {
  it('writes cents back as editable text', () => {
    expect(centsToInput(123450)).toBe('1234.50');
    expect(centsToInput(5000)).toBe('50');
    expect(centsToInput(5)).toBe('0.05');
  });
});

describe('pressCentsKey (cents first)', () => {
  const type = (keys: string[], start = '') =>
    keys.reduce((value, key) => pressCentsKey(value, key as never), start);

  it('fills cents first, like a cash register', () => {
    expect(type(['1'])).toBe('0.01');
    expect(type(['1', '2'])).toBe('0.12');
    expect(type(['1', '2', '3', '4'])).toBe('12.34');
  });

  it('adds two zeros, takes the last digit off, and empties at zero', () => {
    expect(type(['1', '2', '00'])).toBe('12.00');
    expect(type(['1', '2', 'back'])).toBe('0.01');
    expect(type(['1', 'back'])).toBe('');
    expect(type(['0', '0'])).toBe('');
    expect(type(['00'])).toBe('');
  });

  it('carries on from an amount already there, and stops at $999,999,999.99', () => {
    expect(type(['5'], '150')).toBe('1500.05');
    expect(type(['9'], '999999999.99')).toBe('999999999.99');
  });
});

describe('pressAmountKey', () => {
  const type = (keys: string) =>
    keys
      .split('')
      .reduce((value, key) => pressAmountKey(value, (key === '<' ? 'back' : key) as never), '');

  it('builds an amount digit by digit', () => {
    expect(type('2450')).toBe('2450');
    expect(type('24.50')).toBe('24.50');
  });

  it('allows at most two decimals and one dot', () => {
    expect(type('1.234')).toBe('1.23');
    expect(type('1..5')).toBe('1.5');
  });

  it('starts with 0 when the dot comes first', () => {
    expect(type('.5')).toBe('0.5');
  });

  it('replaces a lone leading zero', () => {
    expect(type('05')).toBe('5');
    expect(type('0.05')).toBe('0.05');
  });

  it('deletes with back', () => {
    expect(type('24.5<<')).toBe('24');
    expect(type('<')).toBe('');
  });

  it('caps whole digits at nine', () => {
    expect(type('1234567890')).toBe('123456789');
  });
});

describe('amountTextToCents', () => {
  it('reads pad text, treating empty as zero', () => {
    expect(amountTextToCents('24.50')).toBe(2450);
    expect(amountTextToCents('')).toBe(0);
    expect(amountTextToCents('.')).toBe(0);
  });
});

describe('groupAmountText', () => {
  it('adds thousands commas to the whole part only', () => {
    expect(groupAmountText('1000')).toBe('1,000');
    expect(groupAmountText('1234.5')).toBe('1,234.5');
    expect(groupAmountText('999999999.99')).toBe('999,999,999.99');
    expect(groupAmountText('1234567.')).toBe('1,234,567.');
  });

  it('leaves short amounts, empty text and a lone dot alone', () => {
    expect(groupAmountText('999')).toBe('999');
    expect(groupAmountText('')).toBe('');
    expect(groupAmountText('.')).toBe('.');
    expect(groupAmountText('.5')).toBe('.5');
  });

  it('ignores commas already there', () => {
    expect(groupAmountText('1,0000')).toBe('10,000');
    expect(groupAmountText(groupAmountText('25000'))).toBe('25,000');
  });
});

describe('formatMoney in French', () => {
  afterEach(() => setMoneyLanguage('en'));

  it('writes the number the French way, with the dollar sign after', () => {
    setMoneyLanguage('fr');
    const plain = (text: string) => text.replace(/[  ]/g, ' ');
    expect(plain(formatMoney(123450))).toBe('1 234,50 $');
    expect(plain(formatMoney(123450, { whole: true }))).toBe('1 235 $');
    expect(plain(formatMoney(-500))).toBe('-5,00 $');
    expect(plain(formatMoney(2500, { signed: true }))).toBe('+25,00 $');
    expect(plain(formatMoney(-40, { whole: true }))).toBe('0 $');
    // No break before the "$", so it never ends up alone on the next line.
    expect(formatMoney(100)).toContain(' $');
  });
});

describe('typed amounts in each language', () => {
  afterEach(() => setMoneyLanguage('en'));

  it('reads English: commas are thousands', () => {
    expect(plainAmountText('$1,234.5')).toBe('1234.5');
    expect(amountBoxText('1234.5')).toBe('$1,234.5');
    expect(amountBoxText('')).toBe('');
    expect(decimalMark()).toBe('.');
  });

  it('reads French: the comma (or a dot) is the decimal mark, kept once', () => {
    setMoneyLanguage('fr');
    expect(plainAmountText('12,50 $')).toBe('12.50');
    expect(plainAmountText('1\u202f234')).toBe('1234');
    expect(plainAmountText('1,2,3')).toBe('1.23');
    expect(plainAmountText('4.5')).toBe('4.5');
    expect(amountBoxText('1234.5')).toBe('1\u202f234,5\u00a0$');
    expect(decimalMark()).toBe(',');
  });

  it('leaves the French " $" out of what is typed (it sits beside the box)', () => {
    setMoneyLanguage('fr');
    expect(amountTypedText('1234.5')).toBe('1\u202f234,5');
    expect(amountTypedText('')).toBe('');
    setMoneyLanguage('en');
    expect(amountTypedText('1234.5')).toBe('$1,234.5');
  });
});

describe('progressPercent', () => {
  it('shows a true percent as it is', () => {
    expect(progressPercent(1 - 120000 / 150000)).toBe(20);
    expect(progressPercent(0.29)).toBe(29);
    expect(progressPercent(0)).toBe(0);
    expect(progressPercent(1)).toBe(100);
  });

  it('rounds down, so nothing looks done early', () => {
    expect(progressPercent(280 / 6000)).toBe(4);
    expect(progressPercent(0.9999)).toBe(99);
  });
});
