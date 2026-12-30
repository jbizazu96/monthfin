import type { Cents } from '@/types';

const formatters = {
  en: {
    full: new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }),
    whole: new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }),
  },
  // French writes the number its own way, then the dollar sign after a space: "1 234,50 $".
  // (fr-FR's own currency style says "$US"; MonthFin is in US dollars only, so "$" is enough.)
  fr: {
    full: new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    whole: new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
  },
};

let moneyLanguage: 'en' | 'fr' = 'en';

/** Set by src/lib/i18n when the app's language changes. */
export function setMoneyLanguage(language: 'en' | 'fr'): void {
  moneyLanguage = language;
}

export interface FormatOptions {
  /** Drop cents: $1,413 instead of $1,412.80. Rounds to the nearest dollar. */
  whole?: boolean;
  /** Put a + in front of positive amounts. */
  signed?: boolean;
}

/**
 * Format integer cents as US dollars in the app's language: "$1,412.80" or "1 412,80 $".
 * Rounding happens only here, at display time.
 */
export function formatMoney(cents: Cents, options: FormatOptions = {}): string {
  const shown = options.whole ? Math.round(cents / 100) * 100 : Math.round(cents);
  // Tiny negatives that round to zero would print "-$0".
  const dollars = shown === 0 ? 0 : cents / 100;
  const set = formatters[moneyLanguage];
  const number = (options.whole ? set.whole : set.full).format(dollars);
  const text = moneyLanguage === 'fr' ? `${number}\u00a0$` : number;
  if (options.signed && cents > 0) return `+${text}`;
  return text;
}

const MAX_INTEGER_DIGITS = 9; // up to $999,999,999

/**
 * Turn what a person typed ("1,234.5", "$20", "0.99") into integer cents, without floats.
 * Returns null when the text is not a valid non-negative amount.
 */
export function parseAmountInput(text: string): Cents | null {
  const cleaned = text.replace(/[$,\s]/g, '');
  if (cleaned === '') return null;
  const match = /^(\d*)(?:\.(\d{0,2}))?$/.exec(cleaned);
  if (!match) return null;
  const wholePart = match[1];
  const fraction = match[2] ?? '';
  if (wholePart === '' && fraction === '') return null;
  const integerDigits = wholePart.replace(/^0+(?=\d)/, '');
  if (integerDigits.length > MAX_INTEGER_DIGITS) return null;
  const dollars = integerDigits === '' ? 0 : Number(integerDigits);
  const centsPart = Number(fraction.padEnd(2, '0'));
  return dollars * 100 + centsPart;
}

/** Cents to the plain text an input field shows when editing: 123450 -> "1234.50", 5000 -> "50". */
export function centsToInput(cents: Cents): string {
  const whole = Math.floor(cents / 100);
  const fraction = cents % 100;
  return fraction === 0 ? String(whole) : `${whole}.${String(fraction).padStart(2, '0')}`;
}

/**
 * Put thousands commas in an amount being typed, keeping everything else as typed:
 * "1234.5" -> "1,234.5", "1000000" -> "1,000,000", "12." -> "12.". Commas already in the text
 * are ignored, so it can be run on its own output.
 */
export function groupAmountText(text: string): string {
  const plain = text.replace(/,/g, '');
  const dot = plain.indexOf('.');
  const whole = dot === -1 ? plain : plain.slice(0, dot);
  const rest = dot === -1 ? '' : plain.slice(dot);
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + rest;
}

/**
 * What a person typed in an amount box, back to plain "1234.5" text (digits and one dot).
 * English: commas are thousands. French: spaces are thousands and the comma (or a dot) is the
 * decimal mark, so "12,50" is twelve fifty, never 1,250.
 */
export function plainAmountText(typed: string): string {
  if (moneyLanguage === 'en') return typed.replace(/[^0-9.]/g, '');
  const unified = typed.replace(/[^0-9.,]/g, '').replace(/,/g, '.');
  const dot = unified.indexOf('.');
  if (dot === -1) return unified;
  return (
    unified.slice(0, dot + 1) +
    unified
      .slice(dot + 1)
      .split('.')
      .join('')
  );
}

/**
 * Plain amount text ("1234.5") as an amount box shows it while typing:
 * "$1,234.5" in English, "1 234,5 $" in French. Empty stays empty.
 */
export function amountBoxText(plain: string): string {
  if (plain === '') return '';
  const grouped = groupAmountText(plain);
  if (moneyLanguage === 'en') return `$${grouped}`;
  return `${grouped.split(',').join('\u202f').replace('.', ',')}\u00a0$`;
}

/**
 * The part of an amount box people type in. English keeps "$1,234.5" (the sign comes first,
 * so the cursor never ends up behind it); French types "1 234,5" and shows " $" beside the box,
 * so the cursor never sits after the sign and backspace always deletes a digit.
 */
export function amountTypedText(plain: string): string {
  const box = amountBoxText(plain);
  return moneyLanguage === 'fr' ? box.replace(/\u00a0\$$/, '') : box;
}

/** The decimal mark people see on the amount pad and in typed amounts: "." or ",". */
export function decimalMark(): string {
  return moneyLanguage === 'fr' ? ',' : '.';
}

export type AmountKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.' | 'back';

/**
 * Reducer for the amount pad. `value` is what the pad shows without the $ sign, e.g. "24.50".
 * Keeps at most 2 decimals and 9 whole digits, and no leading zeros.
 */
export function pressAmountKey(value: string, key: AmountKey): string {
  if (key === 'back') return value.slice(0, -1);
  const parts = value.split('.');
  const whole = parts[0];
  const fraction = parts[1];
  if (key === '.') {
    if (fraction !== undefined) return value;
    return (value === '' ? '0' : value) + '.';
  }
  if (fraction !== undefined) {
    return fraction.length >= 2 ? value : value + key;
  }
  if (whole === '0') return key;
  if (whole.length >= MAX_INTEGER_DIGITS) return value;
  return value + key;
}

/** The number pad's keys since it fills cents first: digits, "00" and backspace. */
export type CentsKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '00' | 'back';

/**
 * The number pad, cents first (Josue's request, like a cash register): each digit pushes the
 * amount left, so 1, 2, 3, 4 reads $0.01, $0.12, $1.23, $12.34 and nobody taps "." to type
 * cents. "00" adds two zeros ($12 then $1,200), backspace takes the last digit off. `value` is
 * the pad text ("24.50"); the answer is the same kind of text, '' for nothing.
 */
export function pressCentsKey(value: string, key: CentsKey): string {
  const cents = amountTextToCents(value);
  const next =
    key === 'back' ? Math.floor(cents / 10) : key === '00' ? cents * 100 : cents * 10 + Number(key);
  // Up to $999,999,999.99, like typing it with the decimal point.
  if (next >= 10 ** (MAX_INTEGER_DIGITS + 2)) return value;
  return next === 0 ? '' : (next / 100).toFixed(2);
}

/** The pad's text as cents. Empty or "." is 0. */
export function amountTextToCents(value: string): Cents {
  return parseAmountInput(value) ?? 0;
}

/**
 * Progress on a debt or a goal (a share from 0 to 1) as a whole percent, the same on every page.
 * Rounded down, so nothing says 100% before it is done; the tiny extra keeps a true 20% from
 * showing as 19% (computers store 1 - 1200 / 1500 as 0.19999...).
 */
export function progressPercent(share: number): number {
  return Math.floor(share * 100 + 1e-6);
}
