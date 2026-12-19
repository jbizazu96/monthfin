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

/** The pad's text as cents. Empty or "." is 0. */
export function amountTextToCents(value: string): Cents {
  return parseAmountInput(value) ?? 0;
}
